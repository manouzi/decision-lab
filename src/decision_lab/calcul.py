"""Calculs lourds : plafonds et exécution bornée (ADR 304).

Les routes FastAPI déclarées `def` (synchrones) s'exécutent déjà hors de la
boucle d'événements, dans un groupe d'au plus 40 fils. Sans autre limite,
40 simulations simultanées satureraient une machine partagée. D'où :

- `plafonner_tirages(n)` : borne tout nombre de tirages à `config.MAX_TIRAGES` ;
- `@calcul_lourd` : au plus `config.MAX_FILS_CALCUL` calculs lourds en même
  temps ; les suivants attendent leur tour (jusqu'à `ATTENTE_MAX` secondes,
  puis erreur 503 explicite plutôt qu'un serveur figé).
  NumPy libère le verrou global de Python pendant ses calculs vectorisés :
  des fils suffisent, sans coût de démarrage de processus.
- `en_fil(f, ...)` : version `async`, pour une route `async def`.

Usage :
    from decision_lab.calcul import calcul_lourd, plafonner_tirages

    @routeur.post("/simuler")
    @calcul_lourd
    def simuler(corps: dict) -> dict:
        n = plafonner_tirages(corps.get("tirages"), defaut=10_000)
        ...
"""

from __future__ import annotations

import functools
import threading
import time
from typing import Any, Callable, TypeVar

from fastapi import HTTPException
from starlette.concurrency import run_in_threadpool

from decision_lab import config

T = TypeVar("T")
ATTENTE_MAX = 30.0
_jetons = threading.BoundedSemaphore(max(1, config.MAX_FILS_CALCUL))
_mesures: dict[str, list[float]] = {}
_verrou_mesures = threading.Lock()


def plafonner_tirages(n: Any, defaut: int = 10_000, minimum: int = 10) -> int:
    """Nombre de tirages sûr : entier, au moins `minimum`, au plus `config.MAX_TIRAGES`."""
    try:
        n = int(n) if n is not None else defaut
    except (TypeError, ValueError):
        n = defaut
    return max(minimum, min(n, config.MAX_TIRAGES))


def _noter(nom: str, duree: float) -> None:
    with _verrou_mesures:
        l = _mesures.setdefault(nom, [])
        l.append(duree)
        del l[:-50]  # on garde les 50 dernières mesures


def mesures() -> dict[str, dict[str, float]]:
    """Durées récentes des calculs lourds (pour /api/systeme/performances)."""
    with _verrou_mesures:
        return {nom: {"appels": len(l), "moyenne_ms": 1000 * sum(l) / len(l), "max_ms": 1000 * max(l)}
                for nom, l in _mesures.items() if l}


def calcul_lourd(f: Callable[..., T]) -> Callable[..., T]:
    """Borne le nombre de calculs lourds simultanés ; mesure leur durée."""

    @functools.wraps(f)
    def enveloppe(*args: Any, **kwargs: Any) -> T:
        if not _jetons.acquire(timeout=ATTENTE_MAX):
            raise HTTPException(503, "Trop de calculs en cours : réessayez dans quelques secondes.")
        t = time.perf_counter()
        try:
            return f(*args, **kwargs)
        finally:
            _jetons.release()
            _noter(f.__name__, time.perf_counter() - t)

    return enveloppe


async def en_fil(f: Callable[..., T], *args: Any, **kwargs: Any) -> T:
    """Exécute un calcul lourd hors de la boucle d'événements, avec la même borne."""
    return await run_in_threadpool(calcul_lourd(f), *args, **kwargs)
