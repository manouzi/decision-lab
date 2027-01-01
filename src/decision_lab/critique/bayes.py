"""Mise à jour bayésienne en cotes : a priori × rapports de vraisemblance → a posteriori.

Calcul exact, sans tirage aléatoire. Les indices sont supposés conditionnellement
indépendants : c'est l'hypothèse la plus fragile, et elle est rappelée dans la réponse.
"""

from __future__ import annotations

import math
from dataclasses import dataclass


class ErreurBayes(ValueError):
    pass


@dataclass
class Indice:
    libelle: str
    rapport: float  # P(E | H) / P(E | non H)
    p_si_vrai: float | None = None
    p_si_faux: float | None = None


def indice(libelle: str, rapport: float | None = None, p_si_vrai: float | None = None,
           p_si_faux: float | None = None) -> Indice:
    if rapport is None:
        if p_si_vrai is None or p_si_faux is None:
            raise ErreurBayes(f"« {libelle} » : donner un rapport, ou P(indice | vrai) et P(indice | faux)")
        for p in (p_si_vrai, p_si_faux):
            if not 0 <= p <= 1:
                raise ErreurBayes(f"« {libelle} » : une probabilité doit être comprise entre 0 et 1")
        if p_si_vrai == 0:
            raise ErreurBayes(f"« {libelle} » : P(indice | vrai) = 0 signifie que cet indice réfute l'hypothèse à coup sûr ; "
                              "le calcul ne sert plus à rien. Si ce n'est pas certain, choisir une valeur faible mais non nulle")
        if p_si_faux == 0:
            raise ErreurBayes(f"« {libelle} » : P(indice | faux) = 0 rendrait l'indice infaillible ; choisir une valeur prudente")
        rapport = p_si_vrai / p_si_faux
    if not (rapport > 0 and math.isfinite(rapport)):
        raise ErreurBayes(f"« {libelle} » : le rapport de vraisemblance doit être un nombre positif")
    return Indice(libelle, float(rapport), p_si_vrai, p_si_faux)


def _proba(log_cote: float) -> float:
    """Logistique stable : ne déborde pas, même pour des cotes astronomiques."""
    if log_cote >= 0:
        return 1.0 / (1.0 + math.exp(-log_cote))
    e = math.exp(log_cote)
    return e / (1.0 + e)


def _cote(log_cote: float) -> float:
    """Cote affichable ; bornée à ±1e300 plutôt que infinie (le calcul, lui, reste en logarithmes)."""
    return math.exp(max(-690.0, min(690.0, log_cote)))


def mettre_a_jour(apriori: float, indices: list[Indice]) -> dict:
    """Calcul en log-cotes (somme des logarithmes des rapports) : exact et sans débordement."""
    if not 0 < apriori < 1:
        raise ErreurBayes("la probabilité a priori doit être strictement comprise entre 0 et 1 (0 ou 1 interdisent toute révision)")
    lc0 = math.log(apriori) - math.log1p(-apriori)
    lc = lc0
    etapes = []
    for ind in indices:
        avant = lc
        lc += math.log(ind.rapport)
        etapes.append({
            "libelle": ind.libelle, "rapport": ind.rapport,
            "poids_decibans": 10 * math.log10(ind.rapport),
            "cote_avant": _cote(avant), "cote_apres": _cote(lc),
            "probabilite_apres": _proba(lc),
            "sens": "pour" if ind.rapport > 1 else "contre" if ind.rapport < 1 else "neutre",
        })
    return {
        "apriori": apriori, "cote_apriori": _cote(lc0),
        "etapes": etapes, "cote_aposteriori": _cote(lc), "aposteriori": _proba(lc),
        "rapport_global": _cote(lc - lc0),
        "log10_cote_aposteriori": lc / math.log(10),
    }


HYPOTHESES = [
    "Les indices sont conditionnellement indépendants, sachant l'hypothèse vraie comme sachant qu'elle est fausse : deux témoins qui se sont parlé, ou le même test refait sur la même personne (même cause possible de faux positif), ne comptent pas double.",
    "Les probabilités saisies (a priori, vraisemblances) traduisent vos croyances ; le calcul est exact, pas ses entrées.",
    "L'hypothèse et son contraire épuisent les possibilités (H ou non H).",
]
LIMITES = [
    "Le résultat hérite de la fragilité de l'a priori : essayez plusieurs valeurs plausibles.",
    "Des rapports de vraisemblance corrélés, multipliés comme s'ils étaient indépendants, gonflent la confiance.",
    "Aucune valeur extrême (0 %, 100 %) n'est admise : elle rendrait la croyance imperméable à toute preuve.",
]
