"""Expérience 10 — Robustesse face à l'incertitude (choix d'une capacité face à une demande incertaine)."""

from __future__ import annotations

import numpy as np
from scipy import stats

FICHE = {
    "id": "robustesse", "numero": 10, "auteur": "modelisation",
    "titre": "Robustesse face à l'incertitude",
    "sous_titre": "La meilleure décision pour la prévision n'est pas la meilleure décision pour l'avenir",
    "probleme": "Atelier Ferrand (fictif) doit fixer sa production avant de connaître la demande. La prévision est "
                "de 100 pièces. Chaque pièce vendue rapporte, chaque pièce invendue coûte.\n\n"
                "Produire exactement la prévision semble raisonnable. Est-ce encore vrai quand la prévision devient "
                "très incertaine ?",
    "prediction": {"question": "Quand l'incertitude sur la demande devient forte (écart-type 40), quelle production "
                               "donne le meilleur profit dans les 10 % de pires années ?",
                   "type": "choix", "choix": [{"valeur": "prevision", "libelle": "produire la prévision (100)"},
                                               {"valeur": "optimale", "libelle": "la quantité qui maximise le profit moyen"},
                                               {"valeur": "prudente", "libelle": "une quantité prudente (80 % de la prévision)"}]},
    "parametres": [
        {"id": "ecart_type", "libelle": "Incertitude sur la demande (écart-type)", "min": 0, "max": 60, "pas": 1, "defaut": 25, "unite": "pièces"},
        {"id": "prix", "libelle": "Prix de vente", "min": 10, "max": 200, "pas": 1, "defaut": 50, "unite": "€"},
        {"id": "cout", "libelle": "Coût de production", "min": 1, "max": 150, "pas": 1, "defaut": 30, "unite": "€"},
        {"id": "biais", "libelle": "Biais de la prévision (demande réelle − prévision)", "min": -40, "max": 40, "pas": 1,
         "defaut": 0, "unite": "pièces", "aide": "Et si la prévision elle-même était fausse ?"},
        {"id": "tirages", "libelle": "Années simulées", "min": 1000, "max": 20000, "pas": 1000, "defaut": 10000},
    ],
    "situations": [
        {"id": "s5", "libelle": "Incertitude faible (5)", "parametres": {"ecart_type": 5}},
        {"id": "s25", "libelle": "Incertitude moyenne (25)", "parametres": {"ecart_type": 25}},
        {"id": "s40", "libelle": "Incertitude forte (40)", "parametres": {"ecart_type": 40}},
        {"id": "biais", "libelle": "Forte, et prévision trop optimiste de 20", "parametres": {"ecart_type": 40, "biais": -20}},
    ],
    "mecanismes": [
        "Le profit espéré dépend de toute la distribution de la demande, pas seulement de sa moyenne : le coût d'une pièce "
        "en trop et le gain manqué d'une pièce en moins ne sont pas symétriques.",
        "La quantité qui maximise le profit moyen est le quantile (prix − coût) / prix de la demande : au-dessus de la "
        "prévision si la marge est forte, en dessous sinon.",
        "Une décision « optimale en moyenne » peut être fragile dans les mauvaises années ; une décision robuste sacrifie "
        "un peu de moyenne pour limiter les pires cas. Aucune n'est bonne en soi : tout dépend de ce qu'on peut se permettre de perdre.",
    ],
    "limites": ["Demande normale (tronquée à 0), prix et coût certains, aucune vente possible l'année suivante.",
                "La quantité « optimale » est calculée avec la distribution supposée : si elle est fausse (biais), "
                "l'optimum ne l'est plus."],
    "application": "Avant d'optimiser un plan pour la prévision, demandez-vous ce qu'il devient si la prévision se trompe "
                   "de 20 % : la réponse guide plus sûrement qu'un optimum calculé sur un seul chiffre.",
    "references": [],
    "comparaison_graphique": None,
}


def profit_espere(Q: float, mu: float, sigma: float, prix: float, cout: float) -> float:
    """Profit espéré analytique (demande normale, troncature négligée) : prix·E[min(D,Q)] − coût·Q."""
    if sigma == 0:
        return prix * min(mu, Q) - cout * Q
    z = (Q - mu) / sigma
    ventes = mu - sigma * (stats.norm.pdf(z) - z * (1 - stats.norm.cdf(z)))
    return prix * ventes - cout * Q


def _reponse_question(prix: float, cout: float, graine: int) -> str:
    """Réponse à la question de prédiction : écart-type 40, prévision sans biais, 10 % des pires années."""
    D = np.maximum(0, 100 + 40 * np.random.default_rng(graine).standard_normal(20000))
    q = {"prevision": 100.0, "optimale": 100 + 40 * stats.norm.ppf((prix - cout) / prix), "prudente": 80.0}
    p10 = {k: np.quantile(prix * np.minimum(D, Q) - cout * Q, 0.1) for k, Q in q.items()}
    return max(p10, key=p10.get)


def simuler(p: dict, graine: int) -> dict:
    rng = np.random.default_rng(graine)
    mu, s, prix, cout = 100.0, float(p["ecart_type"]), float(p["prix"]), float(p["cout"])
    n = p["tirages"]
    if cout >= prix:
        cout = prix - 1
    D = np.maximum(0, mu + p["biais"] + s * rng.standard_normal(n))
    q_opt = mu + s * stats.norm.ppf((prix - cout) / prix) if s > 0 else mu
    options = {"prevision": mu, "optimale": q_opt, "prudente": 0.8 * mu}
    noms = {"prevision": "prévision (100)", "optimale": f"optimale en moyenne ({q_opt:.0f})", "prudente": "prudente (80)"}
    prof = {k: prix * np.minimum(D, Q) - cout * Q for k, Q in options.items()}
    p10 = {k: float(np.quantile(v, 0.1)) for k, v in prof.items()}
    series = []
    for k, Q0 in options.items():
        pts = []
        for ss in range(0, 61, 5):
            Qk = (mu + ss * stats.norm.ppf((prix - cout) / prix)) if (k == "optimale" and ss > 0) else (mu if k == "optimale" else Q0)
            Dk = np.maximum(0, mu + p["biais"] + ss * np.random.default_rng(graine).standard_normal(4000))
            pts.append({"x": ss, "y": float(np.quantile(prix * np.minimum(Dk, Qk) - cout * Qk, 0.1))})
        series.append({"nom": noms[k], "points": pts})
    chiffres = []
    for k in options:
        chiffres.append({"libelle": f"Profit moyen — {noms[k]}", "valeur": round(float(prof[k].mean())), "unite": "€"})
    for k in options:
        chiffres.append({"libelle": f"Profit des 10 % pires années — {noms[k]}", "valeur": round(p10[k]), "unite": "€"})
    return {
        "reponse": _reponse_question(prix, cout, graine),
        "chiffres": chiffres,
        "graphiques": [{"type": "courbes", "titre": "Profit des 10 % pires années selon l'incertitude",
                        "donnees": {"series": series}, "options": {"axeX": "écart-type de la demande", "axeY": "profit (€), quantile 10 %"}},
                       {"type": "histogramme", "titre": "Profit avec la quantité optimale en moyenne",
                        "donnees": {"valeurs": [float(v) for v in prof["optimale"][:5000]]},
                        "options": {"axeX": "profit (€)", "quantiles": [0.1, 0.5, 0.9]}}],
        "commentaire": "Faites varier le biais : la quantité « optimale » n'est optimale que si la distribution supposée est juste.",
        "hypotheses": [f"Demande normale de moyenne {100 + p['biais']:g} (prévision : 100) et d'écart-type {s:g}.",
                       f"Prix {prix:g} €, coût {cout:g} € ; {n} années simulées."],
        "tirages": n,
    }
