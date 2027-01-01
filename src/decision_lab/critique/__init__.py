"""Critical Thinking (mandat §7) : examen structuré d'une affirmation, sans IA.

- `regles` : règles explicites (indices de surface, lacunes de l'examen) ;
- `bayes` : mise à jour bayésienne exacte en cotes ;
- contenus pédagogiques : `contenus/critique/methodes.yaml`, `contenus/critique/biais.yaml`.
"""

from __future__ import annotations

from functools import lru_cache

import yaml

from decision_lab import config

CONTENUS = config.RACINE / "contenus" / "critique"
CHAMPS_METHODE = ("objectif", "fonctionnement", "avantages", "limites", "exemple", "exercice", "application")


@lru_cache(maxsize=1)
def methodes() -> list[dict]:
    return list(yaml.safe_load((CONTENUS / "methodes.yaml").read_text(encoding="utf-8")) or [])


@lru_cache(maxsize=1)
def biais() -> list[dict]:
    return list(yaml.safe_load((CONTENUS / "biais.yaml").read_text(encoding="utf-8")) or [])
