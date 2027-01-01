"""Expérience 2 — Accumulation des projets et dispersion de l'attention."""

from __future__ import annotations

import numpy as np

FICHE = {
    "id": "dispersion-projets", "numero": 2, "auteur": "modelisation",
    "titre": "Accumulation des projets et dispersion de l'attention",
    "sous_titre": "Tout commencer, c'est tout finir tard",
    "probleme": "Cinq projets de taille comparable attendent. On peut les mener un par un, deux par deux… ou tous "
                "de front, pour que « chacun avance ».\n\nChaque projet mené en parallèle coûte un peu de temps de "
                "remise en route. Qu'est-ce que cela change aux dates de livraison ?",
    "prediction": {"question": "Cinq projets de 40 h, 10 h par semaine, tout mené de front : au bout de combien de "
                               "semaines arrive la PREMIÈRE livraison ?",
                   "type": "nombre", "min": 1, "max": 40, "pas": 1, "unite": "semaines"},
    "parametres": [
        {"id": "projets", "libelle": "Nombre de projets", "min": 2, "max": 10, "pas": 1, "defaut": 5},
        {"id": "effort", "libelle": "Effort estimé par projet", "min": 10, "max": 200, "pas": 5, "defaut": 40, "unite": "h"},
        {"id": "heures", "libelle": "Heures disponibles par semaine", "min": 2, "max": 40, "pas": 1, "defaut": 10, "unite": "h"},
        {"id": "en_parallele", "libelle": "Projets menés de front", "min": 1, "max": 10, "pas": 1, "defaut": 5},
        {"id": "cout_changement", "libelle": "Perte par projet supplémentaire mené de front", "min": 0, "max": 0.3,
         "pas": 0.01, "defaut": 0.08, "aide": "Part du temps perdue en remises en route, par projet en plus."},
        {"id": "incertitude", "libelle": "Incertitude sur les efforts (σ lognormal)", "min": 0, "max": 1, "pas": 0.05, "defaut": 0.3},
    ],
    "situations": [
        {"id": "un", "libelle": "Un à la fois", "parametres": {"en_parallele": 1}},
        {"id": "deux", "libelle": "Deux de front", "parametres": {"en_parallele": 2}},
        {"id": "tous", "libelle": "Tous de front", "parametres": {"en_parallele": 10}},
        {"id": "tous0", "libelle": "Tous de front, sans coût de changement", "parametres": {"en_parallele": 10, "cout_changement": 0}},
    ],
    "mecanismes": [
        "Mener k projets de front divise le temps de chacun par k : même sans aucune perte, la première livraison "
        "est repoussée d'un facteur proche de k, sans que la dernière arrive plus tôt.",
        "La perte de remise en route grandit avec k : mener tout de front retarde aussi la dernière livraison.",
        "Une livraison précoce a souvent une valeur propre (retour d'expérience, motivation, revenu) que le parallélisme sacrifie.",
    ],
    "limites": ["Projets indépendants et de même priorité ; aucun projet n'attend un tiers (dans ce cas, en mener "
                "deux de front pour combler les attentes peut être utile).",
                "Perte de changement linéaire, plafonnée à 60 % : une hypothèse, non une mesure."],
    "application": "Limiter le nombre de chantiers ouverts (par exemple deux) raccourcit le délai de chaque livraison "
                   "sans ralentir l'ensemble — sauf si les projets passent beaucoup de temps à attendre.",
    "references": [],
}


def simuler(p: dict, graine: int) -> dict:
    n, E, H = p["projets"], p["effort"], p["heures"]
    k = min(p["en_parallele"], n)
    rng = np.random.default_rng(graine)
    N = 2000
    eff = E * np.exp(p["incertitude"] * rng.standard_normal((N, n)))
    reste = eff.copy()
    fin = np.full((N, n), np.nan)
    # Temps continu, événement par événement : entre deux livraisons, l'ensemble des projets actifs est fixe
    # et chacun avance à vitesse constante. Le temps libéré par une livraison est réaffecté aussitôt.
    horloge = np.zeros(N)
    lignes = np.arange(N)
    for _ in range(n):
        ouverts = np.isnan(fin)
        rang = np.cumsum(ouverts, axis=1)
        actifs = ouverts & (rang <= k)
        m = actifs.sum(axis=1, keepdims=True)
        perte = np.minimum(0.6, p["cout_changement"] * np.maximum(m - 1, 0))
        vitesse = np.where(actifs, H * (1 - perte) / np.maximum(m, 1), 0.0)  # heures par semaine
        duree = np.where(actifs, reste / np.where(vitesse > 0, vitesse, 1), np.inf)
        j = np.argmin(duree, axis=1)
        dt = duree[lignes, j]
        horloge = horloge + dt
        reste = reste - vitesse * dt[:, None]
        fin[lignes, j] = horloge
        reste[lignes, j] = 0.0
    semaines = np.arange(1, int(np.ceil(np.nanmax(fin))) + 1)
    livres_t = [(fin <= t).sum(axis=1).mean() for t in semaines]
    premiere = np.nanmin(fin, axis=1)
    derniere = np.nanmax(fin, axis=1)
    moyenne = np.nanmean(fin, axis=1)
    return {
        "reponse": round(float(np.median(premiere)), 1),
        "chiffres": [{"libelle": "Première livraison (médiane)", "valeur": round(float(np.median(premiere)), 1), "unite": "semaines"},
                     {"libelle": "Délai moyen d'un projet (médiane)", "valeur": round(float(np.median(moyenne)), 1), "unite": "semaines"},
                     {"libelle": "Dernière livraison (médiane)", "valeur": round(float(np.median(derniere)), 1), "unite": "semaines"},
                     {"libelle": "Dernière livraison, 10 % des pires cas", "valeur": round(float(np.quantile(derniere, 0.9)), 1), "unite": "semaines"}],
        "graphiques": [{"type": "courbes", "titre": "Projets livrés au fil des semaines (moyenne)",
                        "donnees": {"series": [{"nom": f"{k} de front", "points": [{"x": i + 1, "y": float(v)} for i, v in enumerate(livres_t)]}]},
                        "options": {"axeX": "semaine", "axeY": "projets livrés", "yZero": True}},
                       {"type": "histogramme", "titre": "Date de la dernière livraison",
                        "donnees": {"valeurs": [float(v) for v in derniere[:2000]]},
                        "options": {"axeX": "semaines", "quantiles": [0.1, 0.5, 0.9]}}],
        "commentaire": "Comparez les situations : la dernière livraison bouge peu (ou recule), la première recule beaucoup.",
        "hypotheses": [f"{N} futurs : efforts réels lognormaux autour de {E} h.", "Temps libéré par un projet livré réaffecté aussitôt au projet suivant."],
        "tirages": N,
    }
