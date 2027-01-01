"""API des modèles mentaux (lecture seule : contenus versionnés dans contenus/modeles/)."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from decision_lab import modeles as mm

routeur = APIRouter(prefix="/api/modeles", tags=["modèles mentaux"])


@routeur.get("")
def lister() -> dict:
    tous = mm.charger_brut()
    return {"modeles": [mm.resume(m) for m in tous.values()], "familles": mm.FAMILLES,
            "parcours": mm.parcours()}


@routeur.get("/carte")
def carte() -> dict:
    return mm.carte(mm.charger_brut())


@routeur.get("/{id}")
def lire(id: str) -> dict:
    tous = mm.charger_brut()
    if id not in tous:
        raise HTTPException(404, "modèle inconnu")
    return mm.rendre(tous[id], tous)
