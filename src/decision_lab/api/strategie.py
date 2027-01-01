"""API du Strategy Lab. Persistance par `/api/documents/strategie`."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Body, HTTPException

from decision_lab import config
from decision_lab.calcul import calcul_lourd
from decision_lab.strategie.analyse import ErreurStrategie, analyser

routeur = APIRouter(prefix="/api/strategie", tags=["stratégie"])


@routeur.post("/analyse")
@calcul_lourd
def analyse(doc: dict[str, Any] = Body(...)) -> dict[str, Any]:
    try:
        return analyser(doc)
    except (ErreurStrategie, ValueError, KeyError, TypeError) as e:
        raise HTTPException(422, f"Stratégie invalide : {e}") from e


def _exemples() -> dict[str, Any]:
    return {str(f.relative_to(config.EXEMPLES).with_suffix("")).replace("/", "--"): f
            for f in sorted(config.EXEMPLES.glob("**/strategie*.json"))}


@routeur.get("/exemples")
def exemples() -> list[dict[str, Any]]:
    sortie = []
    for nom, f in _exemples().items():
        d = json.loads(f.read_text(encoding="utf-8"))
        sortie.append({"nom": nom, "titre": d.get("titre", nom), "objectif": d.get("objectif_lointain")})
    return sortie


@routeur.get("/exemples/{nom}")
def exemple(nom: str) -> dict[str, Any]:
    f = _exemples().get(nom)
    if not f:
        raise HTTPException(404, "exemple introuvable")
    return json.loads(f.read_text(encoding="utf-8"))
