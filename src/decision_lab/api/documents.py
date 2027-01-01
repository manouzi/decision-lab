"""API générique de documents (CRUD). Les modules peuvent l'utiliser
directement ou exposer leurs propres routes validées.

Genres et identifiants sont contrôlés par le stockage (`verifier_nom`) :
une valeur invalide renvoie 400."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Body, HTTPException

from decision_lab.stockage import entrepot, verifier_nom

routeur = APIRouter(prefix="/api/documents", tags=["documents"])


@routeur.get("/{genre}")
def lister(genre: str) -> list[dict[str, Any]]:
    return entrepot().lister(genre)


@routeur.get("/{genre}/{id}")
def lire(genre: str, id: str) -> dict[str, Any]:
    verifier_nom(genre, id)
    doc = entrepot().lire(genre, id)
    if not doc:
        raise HTTPException(404, "document introuvable")
    return doc


@routeur.post("/{genre}")
def creer(genre: str, contenu: dict[str, Any] = Body(...)) -> dict[str, Any]:
    return entrepot().ecrire(genre, contenu)


@routeur.put("/{genre}/{id}")
def remplacer(genre: str, id: str, contenu: dict[str, Any] = Body(...)) -> dict[str, Any]:
    return entrepot().ecrire(genre, contenu, id=id)


@routeur.delete("/{genre}/{id}")
def supprimer(genre: str, id: str) -> dict[str, bool]:
    verifier_nom(genre, id)
    if not entrepot().supprimer(genre, id):
        raise HTTPException(404, "document introuvable")
    return {"supprime": True}


@routeur.get("/{genre}/{id}/historique")
def historique(genre: str, id: str) -> list[dict[str, Any]]:
    verifier_nom(genre, id)
    return entrepot().historique(genre, id)
