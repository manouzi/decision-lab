"""Simulation Playground : liste, fiche et exécution des expériences (format : simulation/experiences/__init__.py)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Body, HTTPException

from decision_lab.calcul import calcul_lourd

from decision_lab.simulation import experiences as xp

routeur = APIRouter(prefix="/api/experiences", tags=["expériences"])


@routeur.get("")
def lister() -> list[dict[str, Any]]:
    return [{k: f.get(k) for k in ("id", "numero", "titre", "sous_titre", "auteur")} for f in xp.fiches()]


@routeur.get("/{ident}")
def fiche(ident: str) -> dict[str, Any]:
    m = xp.modules().get(ident)
    if not m:
        raise HTTPException(404, "expérience introuvable")
    return m.FICHE


@routeur.post("/{ident}/simuler")
@calcul_lourd
def simuler(ident: str, corps: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    """Corps : {parametres?, graine?, comparer?: true}."""
    try:
        graine = int(corps.get("graine", 2027)) % (2**32)
    except (TypeError, ValueError) as e:
        raise HTTPException(422, "graine : entier attendu") from e
    try:
        return xp.executer(ident, corps.get("parametres"), graine, bool(corps.get("comparer", True)))
    except KeyError as e:
        raise HTTPException(404, "expérience introuvable") from e
    except xp.ErreurExperience as e:
        raise HTTPException(422, str(e)) from e
