"""Expérience 5 — Files d'attente et saturation (simulation à événements discrets, comparée à M/M/c)."""

from __future__ import annotations

import heapq
import math

import numpy as np

FICHE = {
    "id": "files-attente", "numero": 5, "auteur": "modelisation",
    "titre": "Files d'attente et saturation",
    "sous_titre": "Pourquoi 90 % d'occupation n'est pas « presque comme 80 % »",
    "probleme": "Un service reçoit des demandes au hasard (un guichet, une équipe support, une boîte de réception). "
                "Tant qu'il est peu occupé, les demandes attendent à peine. On a l'intuition que l'attente grandit "
                "proportionnellement à l'occupation.\n\nVérifions : que se passe-t-il quand l'occupation approche 100 % ?",
    "prediction": {"question": "Quand l'occupation passe de 50 % à 90 %, par combien le temps d'attente moyen est-il "
                               "multiplié (un seul guichet, durées aléatoires) ?",
                   "type": "nombre", "min": 1, "max": 30, "pas": 0.5, "unite": "×"},
    "parametres": [
        {"id": "occupation", "libelle": "Occupation visée", "min": 0.1, "max": 0.98, "pas": 0.01, "defaut": 0.8,
         "unite": "", "aide": "Arrivées / capacité de service."},
        {"id": "guichets", "libelle": "Nombre de guichets", "min": 1, "max": 4, "pas": 1, "defaut": 1},
        {"id": "service_min", "libelle": "Durée moyenne d'un service", "min": 1, "max": 60, "pas": 1, "defaut": 10,
         "unite": "min"},
        {"id": "variabilite", "libelle": "Durée des services", "defaut": "exponentielle",
         "choix": [{"valeur": "exponentielle", "libelle": "très variable (exponentielle)"},
                   {"valeur": "constante", "libelle": "toujours identique"}]},
        {"id": "clients", "libelle": "Demandes simulées", "min": 1000, "max": 20000, "pas": 1000, "defaut": 8000},
    ],
    "situations": [
        {"id": "o50", "libelle": "Occupation 50 %", "parametres": {"occupation": 0.5}},
        {"id": "o80", "libelle": "Occupation 80 %", "parametres": {"occupation": 0.8}},
        {"id": "o95", "libelle": "Occupation 95 %", "parametres": {"occupation": 0.95}},
        {"id": "regulier", "libelle": "95 %, services de durée constante",
         "parametres": {"occupation": 0.95, "variabilite": "constante"}},
    ],
    "mecanismes": [
        "L'attente ne dépend pas seulement de la charge moyenne mais de la variabilité : une rafale d'arrivées crée une "
        "file que le service met longtemps à résorber quand il n'a presque aucune marge.",
        "Pour un guichet avec arrivées et services exponentiels (file M/M/1), l'attente moyenne vaut "
        "ρ/(1−ρ) × durée de service : elle explose quand ρ tend vers 1.",
        "Réduire la variabilité (services réguliers) divise l'attente par deux environ à charge égale ; mutualiser "
        "des guichets la réduit aussi.",
    ],
    "limites": [
        "Arrivées supposées indépendantes et régulières en moyenne (pas d'heures de pointe).",
        "Personne ne renonce ni ne revient : dans la réalité, une file trop longue décourage.",
        "La file est servie dans l'ordre d'arrivée.",
    ],
    "application": "Un agenda rempli à 95 % laisse chaque imprévu s'accumuler : garder 15 à 25 % de temps non planifié "
                   "n'est pas du luxe, c'est ce qui rend l'attente (de vos projets, de vos interlocuteurs) supportable.",
    "references": [],
    "comparaison_graphique": None,
}


def simuler_file(lam: float, mu: float, c: int, n: int, variabilite: str, rng: np.random.Generator):
    """Attentes de n clients (premier arrivé, premier servi, c guichets). Temps en minutes."""
    arrivees = np.cumsum(rng.exponential(1 / lam, n))
    services = rng.exponential(1 / mu, n) if variabilite == "exponentielle" else np.full(n, 1 / mu)
    libres = [0.0] * c
    heapq.heapify(libres)
    attente = np.empty(n)
    for i in range(n):
        t_libre = heapq.heappop(libres)
        debut = max(arrivees[i], t_libre)
        attente[i] = debut - arrivees[i]
        heapq.heappush(libres, debut + services[i])
    return arrivees, attente


def erlang_c_attente(lam: float, mu: float, c: int) -> float:
    """Attente moyenne analytique de la file M/M/c (formule d'Erlang C)."""
    a = lam / mu
    rho = a / c
    if rho >= 1:
        return math.inf
    somme = sum(a**k / math.factorial(k) for k in range(c))
    dernier = a**c / (math.factorial(c) * (1 - rho))
    pc = dernier / (somme + dernier)
    return pc / (c * mu - lam)


def _attente_moyenne(rho, c, s, var, n, graine):
    mu = 1 / s
    lam = rho * c * mu
    _, w = simuler_file(lam, mu, c, n, var, np.random.default_rng(graine))
    return float(np.mean(w[n // 10:]))  # on écarte la mise en route


def simuler(p: dict, graine: int) -> dict:
    rho, c, s, var, n = p["occupation"], p["guichets"], p["service_min"], p["variabilite"], p["clients"]
    mu = 1 / s
    lam = rho * c * mu
    rng = np.random.default_rng(graine)
    # Près de la saturation, la moyenne converge lentement : on allonge la simulation (plafonnée).
    n = int(min(60000, max(n, 2000 / (1 - rho) ** 1.5)))
    arr, w = simuler_file(lam, mu, c, n, var, rng)
    w_stat = w[n // 10:]
    if var == "exponentielle":
        analytique, modele = erlang_c_attente(lam, mu, c), f"M/M/{c}"
    elif c == 1:  # Pollaczek-Khintchine, services constants : Wq = ρ·S / (2(1 − ρ))
        analytique, modele = rho * s / (2 * (1 - rho)), "M/D/1"
    else:
        analytique, modele = None, ""
    # Courbe attente / occupation (simulée + analytique)
    grille = [0.1, 0.3, 0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.93, 0.95, 0.97]
    sim = [{"x": r, "y": _attente_moyenne(r, c, s, var, min(n, 6000), graine + 1)} for r in grille]
    series = [{"nom": "simulation", "points": sim}]
    if var == "exponentielle":
        series.append({"nom": "formule M/M/" + str(c), "points": [{"x": r, "y": erlang_c_attente(r * c * mu, mu, c)} for r in grille]})
    elif c == 1:
        series.append({"nom": "formule M/D/1", "points": [{"x": r, "y": r * s / (2 * (1 - r))} for r in grille]})
    # Réponse exacte (un guichet) : l'attente est proportionnelle à ρ/(1−ρ) quelle que soit la variabilité
    # des services (formule de Pollaczek-Khintchine), soit (0,9/0,1)/(0,5/0,5) = 9.
    ratio = (0.9 / 0.1) / (0.5 / 0.5)
    ratio_sim = _attente_moyenne(0.9, 1, s, var, 30000, graine + 2) / _attente_moyenne(0.5, 1, s, var, 30000, graine + 2)
    # File au fil du temps (nombre de personnes en attente à chaque arrivée, sur les 400 premières)
    k = min(n, 400)
    en_file = [int(np.sum((arr[:i] + w[:i]) > arr[i])) for i in range(k)]
    chiffres = [{"libelle": "Attente moyenne simulée", "valeur": round(float(np.mean(w_stat)), 1), "unite": "min"},
                {"libelle": "Attente dépassée par 5 % des demandes", "valeur": round(float(np.quantile(w_stat, 0.95)), 1), "unite": "min"},
                {"libelle": "Part des demandes servies sans attendre", "valeur": round(100 * float(np.mean(w_stat < 1e-9)), 0), "unite": "%"}]
    if analytique is not None:
        chiffres.insert(1, {"libelle": "Attente moyenne théorique", "valeur": round(analytique, 1), "unite": "min"})
    avert = []
    if rho > 0.93:
        avert.append("Très près de la saturation, la moyenne simulée converge lentement : relancez avec une autre graine "
                     "pour voir combien elle varie.")
    return {
        "reponse": round(ratio, 1),
        "chiffres": chiffres,
        "graphiques": [
            {"type": "courbes", "titre": "Attente moyenne selon l'occupation",
             "donnees": {"series": series}, "options": {"axeX": "occupation", "axeY": "attente moyenne (min)", "yZero": True}},
            {"type": "courbes", "titre": "Personnes en attente, demande après demande",
             "donnees": {"series": [{"nom": "en file", "points": [{"x": i + 1, "y": v} for i, v in enumerate(en_file)]}]},
             "options": {"axeX": "n° de la demande", "axeY": "personnes en attente", "yZero": True}},
        ],
        "commentaire": f"Passer de 50 % à 90 % d'occupation multiplie l'attente par {ratio:.0f} (formule exacte ; "
                       f"{ratio_sim:.1f}".replace(".", ",") + " sur cette simulation), pas par 1,8 : la relation n'est pas linéaire.",
        "hypotheses": [f"Arrivées aléatoires (processus de Poisson), {lam * 60:.1f} demandes par heure.",
                       f"Service {'exponentiel' if var == 'exponentielle' else 'constant'} de {s} min en moyenne, {c} guichet(s)."]
                      + ([f"Attente théorique : formule {modele}."] if modele else ["Pas de formule exacte pour plusieurs guichets à services constants."]),
        "avertissements": avert,
        "tirages": n,
    }
