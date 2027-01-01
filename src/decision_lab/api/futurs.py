"""Future Simulator : Monte-Carlo, scénarios, sensibilité, robustesse des conclusions."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Body, HTTPException

from decision_lab.calcul import calcul_lourd, plafonner_tirages

from decision_lab import config
from decision_lab.simulation import expressions as ex
from decision_lab.simulation import futurs as fu
from decision_lab.simulation.distributions import TYPES

routeur = APIRouter(prefix="/api/futurs", tags=["futurs"])
MAX = min(config.MAX_TIRAGES, 100000)


def _exemples() -> dict[str, Any]:
    trouves = {}
    for chemin in sorted(config.EXEMPLES.glob("**/futurs*.json")):
        try:
            trouves[chemin.stem] = json.loads(chemin.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
    return trouves


@routeur.get("/exemples")
def exemples() -> list[dict[str, Any]]:
    return [{"id": k, "titre": v.get("titre"), "question": v.get("question")} for k, v in _exemples().items()]


@routeur.get("/exemples/{ident}")
def exemple(ident: str) -> dict[str, Any]:
    e = _exemples().get(ident)
    if not e:
        raise HTTPException(404, "exemple introuvable")
    return e


@routeur.get("/distributions")
def distributions() -> dict[str, Any]:
    return {"types": TYPES, "fonctions": sorted(ex.FONCTIONS)}


def _entier(v: Any, defaut: int, lo: int, hi: int) -> int:
    try:
        return max(lo, min(hi, int(v if v is not None else defaut)))
    except (TypeError, ValueError) as e:
        raise HTTPException(422, "entier attendu") from e


@routeur.post("/simuler")
@calcul_lourd
def simuler(corps: dict[str, Any] = Body(...)) -> dict[str, Any]:
    """Corps : {modele, tirages?, graine?, condition?, fausses?: [ids d'hypothèses supposées fausses]}."""
    try:
        return fu.simuler(corps.get("modele") or {}, tirages=max(100, min(MAX, plafonner_tirages(corps.get("tirages"), 10000))),
                          graine=_entier(corps.get("graine"), 2027, 0, 2**32 - 1),
                          condition=corps.get("condition") or None, fausses=corps.get("fausses") or None,
                          bornes_classes=corps.get("bornes_classes"))
    except (fu.ErreurModele, ex.ErreurExpression) as e:
        raise HTTPException(422, str(e)) from e


@routeur.post("/sobol")
@calcul_lourd
def sobol(corps: dict[str, Any] = Body(...)) -> dict[str, Any]:
    try:
        return fu.sobol(corps.get("modele") or {}, base=_entier(corps.get("base"), 2048, 256, 8192),
                        graine=_entier(corps.get("graine"), 2027, 0, 2**32 - 1))
    except (fu.ErreurModele, ex.ErreurExpression) as e:
        raise HTTPException(422, str(e)) from e


@routeur.post("/expression")
def expression(corps: dict[str, Any] = Body(...)) -> dict[str, Any]:
    """Vérifie une expression sans la calculer : {expression, noms: [...]}."""
    try:
        ex.analyser(corps.get("expression", ""), set(corps.get("noms") or []))
        return {"valide": True, "erreur": None}
    except ex.ErreurExpression as e:
        return {"valide": False, "erreur": str(e)}
