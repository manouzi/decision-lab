"""Analyse de carte de système (System Mapper) : boucles, dépendances, goulots, effets indirects, leviers."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Body, HTTPException

from decision_lab.systemes.analyse import ErreurCarte, analyser

routeur = APIRouter(prefix="/api/carte", tags=["carte"])


@routeur.post("/analyse")
def analyse(carte: dict[str, Any] = Body(...)) -> dict[str, Any]:
    """Corps : une carte au format CONTRATS §4 (noeuds, liens). Réponse : enveloppe §2."""
    try:
        return analyser(carte)
    except ErreurCarte as e:
        raise HTTPException(422, str(e)) from e
