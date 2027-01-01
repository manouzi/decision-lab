"""Routeurs de l'API.

Contrat : chaque module `api/<nom>.py` expose une variable `routeur`
(un `fastapi.APIRouter`). Ils sont découverts automatiquement au démarrage :
ajouter un module ne demande de modifier aucun fichier partagé.
Préfixe conseillé : `/api/<nom>`.
"""

from __future__ import annotations

import importlib
import pkgutil

from fastapi import APIRouter


def routeurs() -> list[tuple[str, APIRouter]]:
    trouves = []
    for info in sorted(pkgutil.iter_modules(__path__), key=lambda i: i.name):
        if info.name.startswith("_"):
            continue
        module = importlib.import_module(f"{__name__}.{info.name}")
        routeur = getattr(module, "routeur", None)
        if isinstance(routeur, APIRouter):
            trouves.append((info.name, routeur))
    return trouves
