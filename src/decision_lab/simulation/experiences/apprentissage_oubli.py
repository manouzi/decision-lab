"""Expérience 1 — Apprentissage, oubli et répétition (modèle simplifié de stabilité de la mémoire)."""

from __future__ import annotations

import math

import numpy as np

FICHE = {
    "id": "apprentissage-oubli", "numero": 1, "auteur": "modelisation",
    "titre": "Apprentissage, oubli et répétition",
    "sous_titre": "Même temps d'étude, souvenirs très différents",
    "probleme": "Inès (personnage fictif) dispose de six séances pour apprendre une notion. Elle peut les enchaîner "
                "la même semaine, les répartir régulièrement, ou les espacer de plus en plus.\n\n"
                "Le temps total est identique. Le souvenir, deux mois plus tard, l'est-il aussi ?",
    "prediction": {"question": "Un mois après le test, quelle répartition des séances laisse le meilleur souvenir ?",
                   "type": "choix", "choix": [{"valeur": "massee", "libelle": "tout enchaîner juste avant"},
                                               {"valeur": "reguliere", "libelle": "intervalles réguliers"},
                                               {"valeur": "croissante", "libelle": "intervalles croissants"},
                                               {"valeur": "egal", "libelle": "à peu près pareil"}]},
    "parametres": [
        {"id": "seances", "libelle": "Nombre de séances", "min": 2, "max": 12, "pas": 1, "defaut": 6},
        {"id": "jour_test", "libelle": "Jour du test", "min": 7, "max": 180, "pas": 1, "defaut": 60},
        {"id": "stabilite", "libelle": "Stabilité initiale du souvenir", "min": 0.5, "max": 10, "pas": 0.5, "defaut": 1.5,
         "unite": "jours", "aide": "Durée au bout de laquelle le souvenir tombe à 37 % sans révision."},
        {"id": "gain", "libelle": "Gain de stabilité par révision", "min": 0.5, "max": 6, "pas": 0.1, "defaut": 2.5,
         "aide": "Une révision multiplie la stabilité par 1 + gain × (part oubliée)."},
        {"id": "variabilite", "libelle": "Variabilité d'une personne à l'autre", "min": 0, "max": 0.8, "pas": 0.05,
         "defaut": 0.3, "aide": "Dispersion lognormale de la stabilité initiale et du gain."},
    ],
    "situations": [
        {"id": "rapide", "libelle": "Test dans 2 semaines", "parametres": {"jour_test": 14}},
        {"id": "standard", "libelle": "Test dans 2 mois", "parametres": {"jour_test": 60}},
        {"id": "long", "libelle": "Test dans 6 mois", "parametres": {"jour_test": 180}},
    ],
    "mecanismes": [
        "Sans révision, un souvenir décline à peu près exponentiellement : R(t) = exp(−t / S), S étant sa stabilité.",
        "Une révision augmente la stabilité, et d'autant plus que le souvenir avait commencé à s'effacer "
        "(réviser ce qu'on sait parfaitement rapporte peu).",
        "Enchaîner les séances donne une excellente impression à court terme, mais la stabilité augmente peu : "
        "le souvenir s'effondre ensuite.",
    ],
    "limites": [
        "Modèle volontairement simplifié (une seule « stabilité », gain multiplicatif) : ses paramètres ne sont "
        "calibrés sur aucune donnée réelle.",
        "Il ignore la profondeur de compréhension, les liens entre notions, le sommeil, la motivation.",
        "La rétention est une probabilité de rappel moyenne, pas une mesure de compétence.",
    ],
    "application": "Pour ce qui doit durer (une compétence, une langue), prévoir des révisions espacées de plus en plus "
                   "rapporte davantage que des séances rapprochées, à temps égal.",
    "references": [],
}


def _calendriers(n: int, test: int) -> dict[str, list[float]]:
    massee = [max(0.0, test - 7 + 7 * k / n) for k in range(n)]
    reguliere = [test * k / n for k in range(n)]
    # intervalles croissants (géométriques) entre 0 et ~85 % de l'horizon
    q = 1.6
    poids = np.cumsum([0] + [q**k for k in range(n - 1)])
    croissante = list(0.85 * test * poids / poids[-1]) if n > 1 else [0.0]
    return {"massee": massee, "reguliere": reguliere, "croissante": croissante}


def retention(jours: np.ndarray, seances: list[float], S0: np.ndarray, gain: np.ndarray) -> np.ndarray:
    """Rétention moyenne (sur les personnes) à chaque jour. S0, gain : (N,)."""
    N = S0.shape[0]
    S = S0.copy()
    derniere = np.full(N, seances[0])
    out = np.zeros((N, len(jours)))
    j = 0
    prochaines = list(seances[1:]) + [math.inf]
    k = 0
    for i, t in enumerate(jours):
        while t >= prochaines[k]:
            tr = prochaines[k]
            R = np.exp(-(tr - derniere) / S)
            S = S * (1 + gain * (1 - R))
            derniere = np.full(N, tr)
            k += 1
        out[:, i] = np.where(t >= seances[0], np.exp(-(t - derniere) / S), 0.0)
        j += 1
    return out.mean(axis=0)


def simuler(p: dict, graine: int) -> dict:
    n, test = p["seances"], p["jour_test"]
    rng = np.random.default_rng(graine)
    N = 2000
    sig = p["variabilite"]
    S0 = p["stabilite"] * np.exp(sig * rng.standard_normal(N))
    G = p["gain"] * np.exp(sig * rng.standard_normal(N))
    jours = np.linspace(0, test + 10, 240)
    cal = _calendriers(n, test)
    noms = {"massee": "tout enchaîné avant le test", "reguliere": "intervalles réguliers", "croissante": "intervalles croissants"}
    series, au_test = [], {}
    for k, s in cal.items():
        r = retention(jours, s, S0, G)
        series.append({"nom": noms[k], "points": [{"x": float(x), "y": float(100 * y)} for x, y in zip(jours, r)]})
        au_test[k] = float(100 * retention(np.array([float(test)]), s, S0, G)[0])
        au_test[k + "_plus30"] = float(100 * retention(np.array([float(test + 30)]), s, S0, G)[0])
    meilleur = max(("massee", "reguliere", "croissante"), key=lambda k: au_test[k + "_plus30"])
    tri = sorted((au_test[k + "_plus30"] for k in ("massee", "reguliere", "croissante")), reverse=True)
    reponse = "egal" if tri[0] - tri[-1] < 3 else meilleur
    return {
        "reponse": reponse,
        "chiffres": [{"libelle": f"Rétention au test — {noms[k]}", "valeur": round(au_test[k]), "unite": "%"}
                     for k in ("massee", "reguliere", "croissante")] +
                    [{"libelle": f"Un mois après le test — {noms[k]}", "valeur": round(au_test[k + '_plus30']), "unite": "%"}
                     for k in ("massee", "reguliere", "croissante")],
        "graphiques": [{"type": "courbes", "titre": "Probabilité moyenne de se souvenir",
                        "donnees": {"series": series}, "options": {"axeX": "jour", "axeY": "rétention (%)", "yZero": True}}],
        "commentaire": "Au jour du test, tout enchaîner juste avant semble efficace ; un mois plus tard, l'écart s'inverse.",
        "hypotheses": [f"{n} séances identiques ; {N} personnes simulées, stabilité initiale et gain dispersés "
                       f"(lognormale σ = {sig:g})."],
        "tirages": N,
    }
