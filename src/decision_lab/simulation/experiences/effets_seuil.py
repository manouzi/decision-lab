"""Expérience 7 — Effets de seuil et changements brutaux de comportement (modèle de seuils individuels)."""

from __future__ import annotations

import numpy as np

FICHE = {
    "id": "effets-seuil", "numero": 7, "auteur": "modelisation",
    "titre": "Effets de seuil et changements brutaux de comportement",
    "sous_titre": "Deux groupes presque identiques, deux destins opposés",
    "probleme": "Dans une équipe de 100 personnes, chacun adopte une nouvelle pratique dès qu'une part suffisante des "
                "autres l'a déjà adoptée : c'est son seuil. Quelques pionniers commencent.\n\n"
                "Si l'on rend les seuils un tout petit peu plus divers (sans changer leur moyenne), que devient l'adoption finale ?",
    "prediction": {"question": "Seuils moyens de 25 %, pionniers 5 % : quand on fait passer la dispersion des seuils de "
                               "10 à 12 points, l'adoption finale…",
                   "type": "choix", "choix": [{"valeur": "peu", "libelle": "change peu"},
                                               {"valeur": "beaucoup", "libelle": "change beaucoup"}]},
    "parametres": [
        {"id": "seuil_moyen", "libelle": "Seuil moyen", "min": 5, "max": 60, "pas": 1, "defaut": 25, "unite": "%"},
        {"id": "dispersion", "libelle": "Dispersion des seuils (écart-type)", "min": 0, "max": 30, "pas": 0.5, "defaut": 10, "unite": "pts"},
        {"id": "pionniers", "libelle": "Pionniers (seuil nul)", "min": 0, "max": 30, "pas": 1, "defaut": 5, "unite": "%"},
        {"id": "taille", "libelle": "Taille du groupe", "min": 50, "max": 2000, "pas": 50, "defaut": 100},
        {"id": "repetitions", "libelle": "Groupes simulés", "min": 100, "max": 3000, "pas": 100, "defaut": 1000},
    ],
    "situations": [
        {"id": "d8", "libelle": "Dispersion 8 pts", "parametres": {"dispersion": 8}},
        {"id": "d10", "libelle": "Dispersion 10 pts", "parametres": {"dispersion": 10}},
        {"id": "d12", "libelle": "Dispersion 12 pts", "parametres": {"dispersion": 12}},
        {"id": "d16", "libelle": "Dispersion 16 pts", "parametres": {"dispersion": 16}},
    ],
    "mecanismes": [
        "L'adoption avance tant qu'il existe quelqu'un dont le seuil est sous la part déjà atteinte : c'est une réaction en chaîne.",
        "Il suffit d'un « trou » dans la distribution des seuils pour que la chaîne s'arrête ; un peu plus de diversité "
        "peut combler le trou et tout faire basculer.",
        "Le comportement du groupe ne se déduit pas de la moyenne des préférences individuelles.",
    ],
    "limites": ["Chacun observe tout le groupe (pas de réseau social), seuils fixes, adoption irréversible.",
                "Seuils tirés d'une loi normale bornée à [0, 100 %] : une hypothèse de forme."],
    "application": "Avant de conclure qu'une idée « ne prend pas », demandez-vous si elle n'est pas juste sous un seuil : "
                   "quelques adoptants de plus, au bon endroit, peuvent tout changer — dans un sens comme dans l'autre.",
    "references": [],
    "comparaison_graphique": None,
}


def adoption(seuils: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """seuils : (R, n) en fraction. Renvoie la part finale (R,) et la trajectoire moyenne par tour."""
    R, n = seuils.shape
    s = np.sort(seuils, axis=1)
    part = np.zeros(R)
    traj = []
    for _ in range(n + 1):
        nouveau = (s <= part[:, None] + 1e-12).sum(axis=1) / n
        traj.append(float(nouveau.mean()))
        if np.all(nouveau == part):
            break
        part = nouveau
    return part, np.array(traj)


def _tirer(p, disp, rng, R):
    n = p["taille"]
    s = np.clip(rng.normal(p["seuil_moyen"] / 100, disp / 100, (R, n)), 0, 1)
    k = int(round(p["pionniers"] / 100 * n))
    s[:, :k] = 0.0
    return s


def simuler(p: dict, graine: int) -> dict:
    R = p["repetitions"]
    fin, traj = adoption(_tirer(p, p["dispersion"], np.random.default_rng(graine), R))
    courbe = []
    for d in np.arange(0, 30.5, 1.0):
        f, _ = adoption(_tirer(p, d, np.random.default_rng(graine), min(R, 400)))
        courbe.append({"x": float(d), "y": float(100 * f.mean())})
    a10 = adoption(_tirer({**p, "seuil_moyen": 25, "pionniers": 5}, 10, np.random.default_rng(graine), 400))[0].mean()
    a12 = adoption(_tirer({**p, "seuil_moyen": 25, "pionniers": 5}, 12, np.random.default_rng(graine), 400))[0].mean()
    return {
        "reponse": "beaucoup" if abs(a12 - a10) > 0.15 else "peu",
        "chiffres": [{"libelle": "Adoption finale moyenne", "valeur": round(float(100 * fin.mean()), 1), "unite": "%"},
                     {"libelle": "Groupes où plus de 90 % adoptent", "valeur": round(float(100 * np.mean(fin > 0.9)), 1), "unite": "%"},
                     {"libelle": "Groupes où moins de 20 % adoptent", "valeur": round(float(100 * np.mean(fin < 0.2)), 1), "unite": "%"}],
        "graphiques": [{"type": "courbes", "titre": "Adoption finale selon la dispersion des seuils",
                        "donnees": {"series": [{"nom": f"seuil moyen {p['seuil_moyen']} %", "points": courbe}]},
                        "options": {"axeX": "dispersion des seuils (pts)", "axeY": "adoption finale (%)", "yZero": True}},
                       {"type": "histogramme", "titre": "Adoption finale, groupe par groupe",
                        "donnees": {"valeurs": [float(100 * v) for v in fin]}, "options": {"axeX": "adoption finale (%)", "classes": 25}}],
        "commentaire": f"Avec 25 % de seuil moyen et 5 % de pionniers : {100 * a10:.0f} % d'adoption à 10 pts de dispersion, "
                       f"{100 * a12:.0f} % à 12 pts.",
        "hypotheses": [f"{R} groupes de {p['taille']} personnes, seuils normaux bornés."],
        "tirages": R,
    }
