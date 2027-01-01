"""Analyse coût-bénéfice sur données fictives : actualisation, valeur actuelle nette,
taux de rentabilité interne, délai de récupération, sensibilité au taux."""

from __future__ import annotations

from typing import Any

import numpy as np
from scipy.optimize import brentq


def van(flux: list[float], taux: float) -> float:
    """Valeur actuelle nette ; flux[0] a lieu maintenant (non actualisé)."""
    return float(sum(f / (1 + taux) ** t for t, f in enumerate(flux)))


def tri(flux: list[float]) -> float | None:
    """Taux de rentabilité interne s'il existe et est unique sur ]-0,99 ; 10]."""
    f = lambda r: van(flux, r)  # noqa: E731
    grille = np.concatenate([np.linspace(-0.99, 1, 400), np.linspace(1, 10, 200)[1:]])
    vals = [f(r) for r in grille]
    racines = []
    for a, b, va, vb in zip(grille, grille[1:], vals, vals[1:]):
        if va == 0:
            racines.append(float(a))
        elif va * vb < 0:
            racines.append(float(brentq(f, a, b)))
    return racines[0] if len(racines) == 1 else None


def analyser(doc: dict[str, Any]) -> dict[str, Any]:
    """doc : {"taux": 0.04, "periode": "an", "options": [{"id", "libelle", "couts": [...], "benefices": [...]}],
    "taux_sensibilite": [0, 0.02, ...]}"""
    taux = float(doc.get("taux", 0.04))
    grille = doc.get("taux_sensibilite") or [0.0, 0.02, 0.04, 0.06, 0.08, 0.10]
    sortie = []
    avert = []
    for o in doc["options"]:
        c = list(map(float, o.get("couts", [])))
        b = list(map(float, o.get("benefices", [])))
        n = max(len(c), len(b))
        c += [0.0] * (n - len(c))
        b += [0.0] * (n - len(b))
        flux = [bb - cc for bb, cc in zip(b, c)]
        cumul = np.cumsum([f / (1 + taux) ** t for t, f in enumerate(flux)])
        recup = next((t for t, v in enumerate(cumul) if v >= 0 and t > 0), None)
        vc = van(c, taux)
        r = tri(flux)
        if r is None and any(f < 0 for f in flux) and any(f > 0 for f in flux):
            avert.append(f"{o.get('libelle', o['id'])} : taux de rentabilité interne non unique ou introuvable "
                         "(flux changeant plusieurs fois de signe).")
        sortie.append({
            "id": o["id"], "libelle": o.get("libelle", o["id"]), "flux": flux,
            "van": van(flux, taux), "couts_actualises": vc, "benefices_actualises": van(b, taux),
            "ratio_benefice_cout": van(b, taux) / vc if vc > 0 else None,
            "tri": r, "delai_recuperation": recup,
            "sensibilite": [{"taux": t, "van": van(flux, t)} for t in grille],
        })
    return {
        "resultat": {"taux": taux, "periode": doc.get("periode", "an"), "options": sortie},
        "hypotheses": [f"Taux d'actualisation {taux:.1%} par {doc.get('periode', 'an')} : un gain futur vaut moins "
                       "qu'un gain immédiat ; ce taux traduit une préférence pour le présent et le risque.",
                       "Flux en fin de période, le premier flux ayant lieu maintenant.",
                       "Tout est exprimé dans la même unité (euros fictifs ou heures) : ce qui ne s'y traduit pas est absent."],
        "limites": ["Le classement peut s'inverser selon le taux : regarder la sensibilité.",
                    "Les bénéfices non monétisables (plaisir, sens, apprentissage) n'apparaissent pas ; "
                    "ne pas les oublier dans la matrice de décision."],
        "avertissements": avert,
    }
