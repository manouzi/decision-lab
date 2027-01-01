"""Calibration des prévisions probabilistes (chapitre 13 et ADR 302).

Notations : N prévisions binaires, probabilité annoncée f_i, issue o_i ∈ {0, 1}.

- Score de Brier : BS = (1/N) Σ (f_i − o_i)²  — 0 parfait ; 0,25 pour « toujours 50 % ».
- Décomposition de Murphy (1973), en regroupant les prévisions par **valeur
  annoncée identique** (classes k, effectif n_k, fréquence observée ō_k, ō global) :
    fiabilité  REL = (1/N) Σ n_k (f_k − ō_k)²   (plus petit = mieux calibré)
    résolution RES = (1/N) Σ n_k (ō_k − ō)²     (plus grand = mieux discriminant)
    incertitude UNC = ō (1 − ō)                  (ne dépend que des événements)
  et BS = REL − RES + UNC **exactement** avec ce regroupement.
- Courbe de calibration : 10 intervalles de probabilité, fréquence observée et
  intervalle de Wilson à 95 % (préférable à l'intervalle de Wald pour les petits n
  et les fréquences proches de 0 ou 1).
"""

from __future__ import annotations

import math
from collections import defaultdict
from typing import Iterable

Z95 = 1.959963984540054


def brier(paires: Iterable[tuple[float, int]]) -> float:
    paires = list(paires)
    if not paires:
        raise ValueError("aucune prévision résolue")
    return sum((f - o) ** 2 for f, o in paires) / len(paires)


def decomposition_murphy(paires: Iterable[tuple[float, int]]) -> dict[str, float]:
    paires = list(paires)
    n = len(paires)
    if not n:
        raise ValueError("aucune prévision résolue")
    o_bar = sum(o for _, o in paires) / n
    classes: dict[float, list[int]] = defaultdict(list)
    for f, o in paires:
        classes[round(f, 6)].append(o)
    rel = sum(len(os) * (f - sum(os) / len(os)) ** 2 for f, os in classes.items()) / n
    res = sum(len(os) * (sum(os) / len(os) - o_bar) ** 2 for os in classes.values()) / n
    unc = o_bar * (1 - o_bar)
    return {"fiabilite": rel, "resolution": res, "incertitude": unc, "classes": len(classes),
            "frequence_globale": o_bar}


def wilson(k: int, n: int, z: float = Z95) -> tuple[float, float]:
    if n <= 0:
        return (0.0, 1.0)
    p = k / n
    d = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / d
    demi = z / d * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return (max(0.0, centre - demi), min(1.0, centre + demi))


def courbe(paires: Iterable[tuple[float, int]], intervalles: int = 10) -> list[dict[str, float]]:
    seaux: dict[int, list[tuple[float, int]]] = defaultdict(list)
    for f, o in paires:
        seaux[min(int(f * intervalles), intervalles - 1)].append((f, o))
    points = []
    for i in sorted(seaux):
        s = seaux[i]
        k, n = sum(o for _, o in s), len(s)
        bas, haut = wilson(k, n)
        points.append({"de": i / intervalles, "a": (i + 1) / intervalles, "n": n,
                       "prevision_moyenne": sum(f for f, _ in s) / n, "frequence": k / n,
                       "ic_bas": bas, "ic_haut": haut})
    return points


def analyse(paires: list[tuple[float, int]], minimum: int) -> dict:
    """Enveloppe CONTRATS §2 : résultat, hypothèses, limites, avertissements."""
    n = len(paires)
    hypotheses = [
        "Chaque prévision porte sur un événement binaire, clairement résolu (survenu ou non).",
        "Les prévisions sont traitées comme indépendantes, ce qui est rarement tout à fait vrai.",
        "Les probabilités ont été notées avant de connaître l'issue.",
    ]
    limites = [
        "La décomposition regroupe les prévisions par valeur annoncée identique : avec beaucoup de "
        "valeurs différentes et peu d'observations, la fiabilité paraît plus mauvaise qu'elle n'est.",
        "Un bon score peut venir de prévisions faciles ; comparez des prévisions de difficulté semblable.",
        "La calibration juge des probabilités, pas la qualité des décisions qui en ont découlé.",
    ]
    avertissements: list[str] = []
    if n == 0:
        return {"resultat": {"n": 0, "brier": None, "decomposition": None, "courbe": None,
                             "minimum_courbe": minimum},
                "hypotheses": hypotheses, "limites": limites,
                "avertissements": ["Aucune prévision résolue pour l'instant : rien à mesurer."]}
    bs = brier(paires)
    dec = decomposition_murphy(paires)
    moyenne = sum(f for f, _ in paires) / n
    if n < minimum:
        avertissements.append(
            f"Seulement {n} prévision(s) résolue(s) : la courbe de calibration n'est affichée qu'à partir "
            f"de {minimum}. En dessous, le hasard domine : un score isolé ne dit presque rien.")
    elif n < 100:
        avertissements.append(
            f"Échantillon encore petit ({n} prévisions) : les intervalles sont larges, lisez des tendances, "
            "pas des chiffres précis.")
    return {
        "resultat": {
            "n": n, "brier": bs, "reference_50_50": 0.25,
            "decomposition": dec,
            "calibration_globale": {"probabilite_moyenne": moyenne, "frequence_observee": dec["frequence_globale"],
                                    "ic_frequence": wilson(sum(o for _, o in paires), n)},
            "courbe": courbe(paires) if n >= minimum else None,
            "minimum_courbe": minimum,
        },
        "hypotheses": hypotheses, "limites": limites, "avertissements": avertissements,
    }
