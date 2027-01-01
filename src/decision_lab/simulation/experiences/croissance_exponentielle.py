"""Expérience 3 — Croissance exponentielle et intuition humaine."""

from __future__ import annotations

import math

FICHE = {
    "id": "croissance-exponentielle", "numero": 3, "auteur": "modelisation",
    "titre": "Croissance exponentielle et intuition humaine",
    "sous_titre": "Le dernier doublement fait autant que tous les précédents réunis",
    "probleme": "Une algue couvre un étang et double sa surface chaque jour. L'étang est entièrement couvert le 30e jour.\n\n"
                "Nous raisonnons spontanément de façon linéaire : « la moitié du temps, la moitié du chemin ».",
    "prediction": {"question": "L'étang est entièrement couvert au jour 30 (doublement quotidien). À quel jour était-il "
                               "couvert à moitié ?", "type": "nombre", "min": 1, "max": 30, "pas": 1, "unite": "e jour"},
    "parametres": [
        {"id": "croissance", "libelle": "Croissance par période", "min": 1, "max": 200, "pas": 1, "defaut": 100,
         "unite": "%", "aide": "100 % = doublement à chaque période."},
        {"id": "jour_plein", "libelle": "Période où la capacité est atteinte", "min": 5, "max": 100, "pas": 1, "defaut": 30},
        {"id": "freinage", "libelle": "Freinage à l'approche de la capacité", "defaut": "non",
         "choix": [{"valeur": "non", "libelle": "aucun (exponentielle pure)"},
                   {"valeur": "oui", "libelle": "oui (croissance logistique)"}]},
    ],
    "situations": [
        {"id": "r100", "libelle": "Doublement quotidien", "parametres": {"croissance": 100}},
        {"id": "r10", "libelle": "+10 % par période", "parametres": {"croissance": 10}},
        {"id": "r3", "libelle": "+3 % par période", "parametres": {"croissance": 3}},
    ],
    "mecanismes": [
        "Une croissance proportionnelle à ce qui existe déjà produit des doublements à intervalle fixe : "
        "temps de doublement = ln 2 / ln(1 + r), soit environ 70 / r (en %) pour les petits taux.",
        "Chaque doublement ajoute autant que tout ce qui précède : l'essentiel arrive à la fin, quand il est trop tard "
        "pour réagir si l'on attendait « que ça devienne visible ».",
        "Une ressource limitée freine la croissance (courbe en S) : l'exponentielle n'est jamais éternelle.",
    ],
    "limites": ["Taux supposé constant ; dans la réalité, il varie et n'est connu qu'avec incertitude.",
                "Le modèle logistique suppose une capacité fixe et connue."],
    "application": "Intérêts composés, apprentissage cumulatif, dette technique, propagation d'une rumeur : quand quelque "
                   "chose croît en proportion de lui-même, regardez le temps de doublement, pas la valeur actuelle.",
    "references": [],
}


def simuler(p: dict, graine: int) -> dict:
    r = p["croissance"] / 100
    T = p["jour_plein"]
    td = math.log(2) / math.log(1 + r)
    x0 = (1 + r) ** (-T)  # exponentielle pure : capacité (1) atteinte en T
    horizon = T + max(2, int(T * 0.15))
    logistique = p["freinage"] == "oui"
    pts, pts_lin, pts_log = [], [], []
    x = x0
    for t in range(horizon + 1):
        if t > 0:
            x = x + r * x * (1 - x) if logistique else x * (1 + r)
        y = min(x, 1.0) if not logistique else x
        pts.append({"x": t, "y": 100 * y})
        pts_lin.append({"x": t, "y": 100 * min(1, t / T)})
        pts_log.append({"x": t, "y": math.log10(max(x, 1e-300))})
    moitie = T - td if not logistique else next((q["x"] for q in pts if q["y"] >= 50), T)
    return {
        "reponse": round(moitie, 1),
        "chiffres": [{"libelle": "Temps de doublement", "valeur": round(td, 2), "unite": "périodes"},
                     {"libelle": "Approximation « règle de 70 »", "valeur": round(70 / p["croissance"], 2), "unite": "périodes"},
                     {"libelle": "Couvert à moitié", "valeur": round(moitie, 1), "unite": "e période"},
                     {"libelle": "Couvert à 1 % à la période (0 : dès le départ)",
                      "valeur": round(max(0.0, T - math.log(100) / math.log(1 + r)), 1), "unite": ""}],
        "graphiques": [
            {"type": "courbes", "titre": "Part de l'étang couverte",
             "donnees": {"series": [{"nom": "croissance " + ("logistique" if logistique else "exponentielle"), "points": pts},
                                    {"nom": "intuition linéaire", "points": pts_lin}]},
             "options": {"axeX": "période", "axeY": "% couvert", "yZero": True}},
            {"type": "courbes", "titre": "La même chose en échelle logarithmique (log10 de la surface)",
             "donnees": {"series": [{"nom": "log10(surface)", "points": pts_log}]},
             "options": {"axeX": "période", "axeY": "log10"}},
        ],
        "commentaire": f"Une période avant la fin, l'étang n'est couvert qu'à {100 / (1 + r):.0f} % ; "
                       f"{math.log(100) / math.log(1 + r):.1f} périodes avant, à 1 % seulement.",
        "hypotheses": ["Taux de croissance constant, calcul déterministe (aucun tirage aléatoire)."],
    }
