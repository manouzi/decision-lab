"""Moteurs des expériences 4, 8 et 9 du Simulation Playground (§11).

- 4 : optimisation individuelle et performance collective (congestion, ressource commune) ;
- 8 : coopération et compétition (dilemme du prisonnier itéré, tournoi, dynamique évolutive) ;
- 9 : décider vite ou s'informer (arrêt optimal, valeur d'un échantillon).

Chaque fonction renvoie l'enveloppe de calcul du contrat (§2) avec sa graine.
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np
from scipy import stats

from decision_lab import config

C, D = 1, 0  # coopérer, trahir


def _graine(g: Any) -> int:
    return int(g if g is not None else 12345) % (2**32)


# ============================================================================ expérience 8
STRATEGIES_DPI: dict[str, dict[str, str]] = {
    "cooperant": {"libelle": "Toujours coopérer", "regle": "Coopère à chaque tour."},
    "traitre": {"libelle": "Toujours trahir", "regle": "Trahit à chaque tour."},
    "donnant": {"libelle": "Donnant-donnant", "regle": "Coopère au premier tour, puis imite le dernier coup de l'autre."},
    "genereux": {"libelle": "Donnant-donnant généreux", "regle": "Comme donnant-donnant, mais pardonne une trahison une fois sur trois."},
    "mefiant": {"libelle": "Donnant-donnant méfiant", "regle": "Trahit au premier tour, puis imite le dernier coup de l'autre."},
    "rancunier": {"libelle": "Rancunier", "regle": "Coopère jusqu'à la première trahison de l'autre, puis trahit pour toujours."},
    "pavlov": {"libelle": "Gagne-reste, perd-change", "regle": "Rejoue son coup s'il a obtenu R ou T, change sinon."},
    "hasard": {"libelle": "Au hasard", "regle": "Coopère avec une chance sur deux."},
}


def _coup(nom: str, moi: list[int], lui: list[int], gains_moi: list[float], gains: dict[str, float],
          rng: np.random.Generator) -> int:
    if nom == "cooperant":
        return C
    if nom == "traitre":
        return D
    if nom == "hasard":
        return C if rng.random() < 0.5 else D
    if not lui:
        return D if nom == "mefiant" else C
    if nom in ("donnant", "mefiant"):
        return lui[-1]
    if nom == "genereux":
        return C if lui[-1] == C or rng.random() < 1 / 3 else D
    if nom == "rancunier":
        return D if D in lui else C
    if nom == "pavlov":
        return moi[-1] if gains_moi[-1] >= gains["R"] - 1e-12 else 1 - moi[-1]
    raise ValueError(f"Stratégie inconnue : {nom}")


def partie(a: str, b: str, tours: int, gains: dict[str, float], bruit: float, rng: np.random.Generator) -> tuple[float, float, float]:
    """Joue une partie ; renvoie (gain total de a, gain total de b, taux de coopération)."""
    ha, hb, ga, gb = [], [], [], []
    coop = 0
    for _ in range(tours):
        ca = _coup(a, ha, hb, ga, gains, rng)
        cb = _coup(b, hb, ha, gb, gains, rng)
        if bruit > 0:  # erreur d'exécution : le coup voulu est inversé
            if rng.random() < bruit:
                ca = 1 - ca
            if rng.random() < bruit:
                cb = 1 - cb
        if ca == C and cb == C:
            pa, pb = gains["R"], gains["R"]
        elif ca == C:
            pa, pb = gains["S"], gains["T"]
        elif cb == C:
            pa, pb = gains["T"], gains["S"]
        else:
            pa, pb = gains["P"], gains["P"]
        ha.append(ca); hb.append(cb); ga.append(pa); gb.append(pb)
        coop += ca + cb
    return sum(ga), sum(gb), coop / (2 * tours)


def tournoi(p: dict[str, Any]) -> dict[str, Any]:
    gains = {k: float(p.get("gains", {}).get(k, v)) for k, v in {"T": 5, "R": 3, "P": 1, "S": 0}.items()}
    if not (gains["T"] > gains["R"] > gains["P"] > gains["S"]):
        raise ValueError("Un dilemme du prisonnier exige T > R > P > S.")
    noms = [s for s in p.get("strategies", list(STRATEGIES_DPI)) if s in STRATEGIES_DPI]
    if len(noms) < 2:
        raise ValueError("Il faut au moins deux stratégies.")
    tours = int(min(max(p.get("tours", 100), 1), 1000))
    bruit = float(min(max(p.get("bruit", 0.0), 0.0), 0.5))
    repetitions = int(min(max(p.get("repetitions", 5), 1), 50))
    fin_aleatoire = float(p.get("proba_continuer", 0) or 0)  # ombre de l'avenir : durée géométrique
    graine = _graine(p.get("graine"))
    rng = np.random.default_rng(graine)
    n = len(noms)
    A = np.zeros((n, n))  # gain moyen par tour de i face à j
    coop = np.zeros((n, n))
    for i in range(n):
        for j in range(i, n):
            si, sj, cc = 0.0, 0.0, 0.0
            nb_tours = 0
            for _ in range(repetitions):
                t = tours if not fin_aleatoire else int(min(1000, rng.geometric(1 - fin_aleatoire)))
                gi, gj, c = partie(noms[i], noms[j], t, gains, bruit, rng)
                si += gi; sj += gj; cc += c * t; nb_tours += t
            A[i, j] = si / nb_tours
            A[j, i] = sj / nb_tours
            coop[i, j] = coop[j, i] = cc / nb_tours
    auto = bool(p.get("contre_soi", True))
    masque = np.ones((n, n)) if auto else 1 - np.eye(n)
    score = (A * masque).sum(axis=1) / masque.sum(axis=1)
    # Dynamique évolutive (réplicateur discret) : la part d'une stratégie croît avec son gain moyen.
    generations = int(min(max(p.get("generations", 60), 1), 500))
    x = np.full(n, 1.0 / n)
    if p.get("parts_initiales"):
        x0 = np.array([float(p["parts_initiales"].get(s, 0)) for s in noms])
        if x0.sum() > 0:
            x = x0 / x0.sum()
    traj = [x.tolist()]
    for _ in range(generations):
        f = A @ x
        fm = float(x @ f)
        x = x * f / fm if fm > 0 else x
        x = np.where(x < 1e-9, 0.0, x)
        x = x / x.sum()
        traj.append(x.tolist())
    avert = []
    if 2 * gains["R"] <= gains["T"] + gains["S"]:
        avert.append("2R ≤ T + S : alterner trahison et coopération rapporte autant que coopérer ; le dilemme itéré change de nature.")
    return {
        "resultat": {
            "strategies": [{"id": s, **STRATEGIES_DPI[s], "score_moyen": float(score[k])} for k, s in enumerate(noms)],
            "matrice": A.tolist(), "cooperation": coop.tolist(), "evolution": traj, "gains": gains,
            "tours": tours, "bruit": bruit, "repetitions": repetitions,
        },
        "hypotheses": [
            f"Gains par tour : T={gains['T']:g} (trahir un coopérant), R={gains['R']:g} (coopération mutuelle), "
            f"P={gains['P']:g} (trahison mutuelle), S={gains['S']:g} (être trahi).",
            f"Chaque paire joue {repetitions} partie(s) de {tours} tours" + (
                f" (durée aléatoire : chaque tour est suivi d'un autre avec la probabilité {fin_aleatoire:g})" if fin_aleatoire else "") + ".",
            f"Bruit : chaque coup voulu est inversé avec la probabilité {bruit:g} (erreur d'exécution).",
            "Dynamique évolutive : à chaque génération, la part d'une stratégie est multipliée par son gain moyen "
            "face à la population, rapporté au gain moyen (équation du réplicateur).",
        ],
        "limites": [
            "Le vainqueur dépend de la population de stratégies présentes : un tournoi ne désigne pas « la meilleure stratégie » dans l'absolu.",
            "Les stratégies sont fixes : personne n'apprend ni ne communique.",
            "Un modèle très stylisé de la coopération humaine, qui ignore réputation, normes, sanctions et contexte.",
        ],
        "avertissements": avert,
        "graine": graine,
    }


# ============================================================================ expérience 9
def arret_optimal(p: dict[str, Any]) -> dict[str, Any]:
    """Problème de la secrétaire : observer k candidats sans choisir, puis prendre le premier
    meilleur que tous ceux vus. Objectif « le meilleur ou rien » ou « qualité moins coût d'examen »."""
    n = int(min(max(p.get("candidats", 20), 2), 500))
    cout = float(max(p.get("cout_examen", 0.0), 0.0))
    tirages = int(min(max(p.get("tirages", 5000), 100), config.MAX_TIRAGES // 10))
    graine = _graine(p.get("graine"))
    rng = np.random.default_rng(graine)
    Q = rng.random((tirages, n))  # qualités dans l'ordre d'arrivée
    meilleur = Q.argmax(axis=1)
    cummax = np.maximum.accumulate(Q, axis=1)
    lignes = []
    for k in range(0, n):
        seuil = cummax[:, k - 1] if k > 0 else np.full(tirages, -1.0)
        apres = Q[:, k:] > seuil[:, None]
        choisi = np.where(apres.any(axis=1), k + apres.argmax(axis=1), n - 1)  # sinon : le dernier
        qualite = Q[np.arange(tirages), choisi]
        examines = choisi + 1
        p_best = float(np.mean(choisi == meilleur))
        theorique = 1.0 / n if k == 0 else (k / n) * sum(1.0 / (i - 1) for i in range(k + 1, n + 1))
        lignes.append({"observes": k, "p_meilleur": p_best, "p_meilleur_theorique": theorique,
                       "qualite_moyenne": float(qualite.mean()), "examines_moyen": float(examines.mean()),
                       "utilite_nette": float((qualite - cout * examines).mean())})
    kb = max(lignes, key=lambda l: l["p_meilleur"])["observes"]
    ku = max(lignes, key=lambda l: l["utilite_nette"])["observes"]
    return {
        "resultat": {"candidats": n, "cout_examen": cout, "lignes": lignes,
                     "meilleur_k_pour_le_meilleur": kb, "meilleur_k_pour_l_utilite": ku,
                     "repere_n_sur_e": n / math.e},
        "hypotheses": [
            "Les candidats arrivent un par un dans un ordre aléatoire ; on ne peut pas revenir sur un refus.",
            "On ne connaît que l'ordre relatif des candidats déjà vus, pas leur qualité absolue.",
            "Qualités tirées uniformément entre 0 et 1 ; si personne ne bat les observés, on prend le dernier.",
            f"Objectif « utilité nette » : qualité du candidat choisi moins {cout:g} par candidat examiné.",
        ],
        "limites": ["Dans la vraie vie, on peut souvent revenir en arrière, connaître la qualité absolue, "
                    "ou ignorer combien de candidats viendront : la règle des 37 % ne s'applique alors plus telle quelle."],
        "avertissements": [],
        "graine": graine, "tirages": tirages,
    }


def valeur_echantillon(p: dict[str, Any]) -> dict[str, Any]:
    """Choisir entre une option connue (valeur 0) et une option nouvelle dont l'écart D est incertain :
    D ~ Normale(m0, s0²) a priori. Chaque observation coûte c et vaut D + bruit ~ N(0, σ²).
    Valeur de m observations (préposterieur normal) : E[max(0, D_m)] − max(0, m0) − c·m."""
    m0 = float(p.get("moyenne_a_priori", 0.5))
    s0 = float(max(p.get("incertitude_a_priori", 2.0), 1e-6))
    sig = float(max(p.get("bruit_observation", 3.0), 1e-6))
    c = float(max(p.get("cout_observation", 0.05), 0.0))
    mmax = int(min(max(p.get("observations_max", 40), 1), 400))
    tirages = int(min(max(p.get("tirages", 20000), 100), config.MAX_TIRAGES))
    graine = _graine(p.get("graine"))
    rng = np.random.default_rng(graine)
    sans = max(0.0, m0)
    lignes = []
    Dv = rng.normal(m0, s0, tirages)
    for m in range(0, mmax + 1):
        if m == 0:
            evsi = 0.0
            mc = float(np.mean(np.where(m0 > 0, Dv, 0.0))) - sans
        else:
            s_m = s0**2 / math.sqrt(s0**2 + sig**2 / m)  # écart-type de la moyenne a posteriori
            z = m0 / s_m
            evsi = m0 * stats.norm.cdf(z) + s_m * stats.norm.pdf(z) - sans
            # Vérification par Monte-Carlo : on tire D, m observations, on choisit selon la moyenne a posteriori.
            obs = Dv + rng.normal(0, sig / math.sqrt(m), tirages)
            post = (m0 / s0**2 + obs * m / sig**2) / (1 / s0**2 + m / sig**2)
            mc = float(np.mean(np.where(post > 0, Dv, 0.0))) - sans
        lignes.append({"observations": m, "valeur_information": evsi, "valeur_information_mc": mc,
                       "cout": c * m, "valeur_nette": evsi - c * m})
    meilleur = max(lignes, key=lambda l: l["valeur_nette"])
    evpi = m0 * stats.norm.cdf(m0 / s0) + s0 * stats.norm.pdf(m0 / s0) - sans
    return {
        "resultat": {"lignes": lignes, "observations_optimales": meilleur["observations"], "evpi": evpi,
                     "decision_sans_information": "nouvelle" if m0 > 0 else "connue"},
        "hypotheses": [
            f"Écart de valeur de l'option nouvelle : a priori normal, moyenne {m0:g}, écart-type {s0:g}.",
            f"Chaque observation = vrai écart + bruit normal d'écart-type {sig:g} ; coût {c:g} par observation.",
            "On choisit ensuite l'option dont la valeur espérée a posteriori est la plus grande (neutralité au risque).",
            "Valeur exacte par la formule normale ; vérification indépendante par Monte-Carlo (colonne « simulée »).",
        ],
        "limites": ["Le nombre d'observations est fixé d'avance ; s'arrêter en cours de route selon ce qu'on voit "
                    "(échantillonnage séquentiel) peut faire mieux.",
                    "Les lois normales et l'a priori sont des hypothèses fortes."],
        "avertissements": [],
        "graine": graine, "tirages": tirages,
    }


# ============================================================================ expérience 4
def congestion(p: dict[str, Any]) -> dict[str, Any]:
    """N personnes choisissent chaque jour entre une route fixe (durée a) et une route partagée
    dont la durée croît avec sa fréquentation x : b + c·x^d. Chacun choisit au vu de la veille."""
    a = float(p.get("duree_fixe", 1.0))
    b = float(p.get("duree_base", 0.0))
    c = float(p.get("sensibilite", 1.0))
    dpow = float(max(p.get("exposant", 1.0), 0.1))
    n = int(min(max(p.get("personnes", 200), 2), 5000))
    jours = int(min(max(p.get("jours", 60), 1), 500))
    inertie = float(min(max(p.get("reconsideration", 0.2), 0.0), 1.0))
    graine = _graine(p.get("graine"))
    rng = np.random.default_rng(graine)
    duree_p = lambda x: b + c * x ** dpow  # noqa: E731
    cout_social = lambda x: x * duree_p(x) + (1 - x) * a  # noqa: E731
    grille = np.linspace(0, 1, 10001)
    x_opt = float(grille[np.argmin([cout_social(x) for x in grille])])
    # Équilibre individuel (Wardrop / Nash) : durées égales, ou tout le monde sur la meilleure route.
    if duree_p(1.0) <= a:
        x_eq = 1.0
    elif duree_p(0.0) >= a:
        x_eq = 0.0
    else:
        x_eq = float(grille[np.argmin(np.abs(np.array([duree_p(x) for x in grille]) - a))])
    choix = rng.random(n) < 0.5  # True = route partagée
    serie = []
    for _ in range(jours):
        x = choix.mean()
        dp = duree_p(x)
        serie.append({"part_partagee": float(x), "duree_partagee": float(dp), "duree_moyenne": float(cout_social(x))})
        revoit = rng.random(n) < inertie
        meilleure_partagee = dp < a
        choix = np.where(revoit, meilleure_partagee if dp != a else choix, choix)
    return {
        "resultat": {"serie": serie, "part_optimale": x_opt, "part_equilibre": x_eq,
                     "duree_optimale": cout_social(x_opt), "duree_equilibre": cout_social(x_eq),
                     "prix_de_l_anarchie": cout_social(x_eq) / cout_social(x_opt) if cout_social(x_opt) > 0 else None},
        "hypotheses": [
            f"Route fixe : {a:g} ; route partagée : {b:g} + {c:g} × (part des usagers)^{dpow:g}.",
            f"Chaque jour, {inertie:.0%} des personnes reconsidèrent leur choix en prenant la route la plus rapide de la veille.",
            "Optimum collectif : répartition qui minimise la durée moyenne ; équilibre individuel : plus personne "
            "n'a intérêt à changer seul de route.",
        ],
        "limites": ["Personnes identiques, information parfaite sur la veille, aucune coordination.",
                    "Réduire la durée moyenne peut imposer à certains une durée plus longue : l'optimum collectif pose "
                    "une question d'équité que ce calcul ne tranche pas."],
        "avertissements": [] if inertie < 0.9 else ["Reconsidération très forte : tout le monde change en même temps, d'où des oscillations."],
        "graine": graine,
    }


def communs(p: dict[str, Any]) -> dict[str, Any]:
    """Ressource renouvelable partagée (croissance logistique). Un usager « libre » optimise pour lui :
    il augmente son prélèvement chaque année tant que celui-ci rapporte (course au prélèvement) ;
    un coopérant s'en tient à un quota égal à sa part du rendement maximal durable."""
    K = float(p.get("capacite", 1000.0))
    r = float(p.get("croissance", 0.3))
    n = int(min(max(p.get("usagers", 10), 1), 200))
    s0 = float(p.get("stock_initial", 0.8 * K))
    effort0 = float(min(max(p.get("effort_individuel", 0.02), 0.0), 1.0))  # part du stock prélevée par un usager libre
    escalade = float(min(max(p.get("escalade", 0.0), 0.0), 1.0))
    part_coop = float(min(max(p.get("part_cooperants", 0.0), 0.0), 1.0))
    annees = int(min(max(p.get("annees", 50), 1), 500))
    alea = float(max(p.get("alea_croissance", 0.0), 0.0))
    graine = _graine(p.get("graine"))
    rng = np.random.default_rng(graine)
    rmd = r * K / 4  # rendement maximal durable de la croissance logistique
    quota = rmd / n
    nc = round(part_coop * n)
    S = s0
    effort = effort0
    serie = [{"stock": S, "prelevement": 0.0, "gain_cooperant": 0.0, "gain_libre": 0.0, "effort_libre": effort}]
    cumul_coop, cumul_libre = 0.0, 0.0
    annee_effondrement = None
    for an in range(1, annees + 1):
        libre = (n - nc) * effort * S
        coop = nc * min(quota, S / n)
        prelev = min(S, libre + coop)
        fac = prelev / max(libre + coop, 1e-12)
        g_coop = coop * fac / nc if nc else 0.0
        g_libre = libre * fac / (n - nc) if n - nc else 0.0
        cumul_coop += g_coop
        cumul_libre += g_libre
        S = S - prelev
        S = max(0.0, S + r * S * (1 - S / K) * (1 + alea * rng.normal()))
        # Course au prélèvement : l'usager libre garde tout le gain de son prélèvement et ne supporte
        # qu'un n-ième de la perte de stock ; il augmente donc son prélèvement tant qu'il rapporte.
        if g_libre > 1e-9:
            effort = min(1.0, effort * (1 + escalade))
        if annee_effondrement is None and S < 0.05 * K:
            annee_effondrement = an
        serie.append({"stock": S, "prelevement": prelev, "gain_cooperant": g_coop, "gain_libre": g_libre, "effort_libre": effort})
    return {
        "resultat": {"serie": serie, "rendement_maximal_durable": rmd, "quota_individuel": quota,
                     "cooperants": nc, "usagers": n, "gain_cumule_cooperant": cumul_coop if nc else None,
                     "gain_cumule_libre": cumul_libre if n - nc else None, "effondrement": S < 0.05 * K,
                     "annee_effondrement": annee_effondrement},
        "hypotheses": [
            f"Croissance logistique : taux {r:g}, capacité {K:g} ; rendement maximal durable r·K/4 = {rmd:g}.",
            f"Usager libre : prélève d'abord {effort0:.1%} du stock par an, puis augmente de {escalade:.0%} par an "
            "tant que prélever rapporte. "
            f"Coopérant : quota de {quota:.1f} par an (part égale du rendement maximal durable).",
        ],
        "limites": ["Modèle de ressource très simplifié (pêcherie, nappe, attention d'une équipe…).",
                    "Des communautés réelles gèrent durablement des ressources communes par des règles locales : "
                    "la tragédie n'est pas une fatalité (travaux d'Elinor Ostrom)."],
        "avertissements": [],
        "graine": graine,
    }
