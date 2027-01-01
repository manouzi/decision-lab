"""Expérience 6 — Propagation d'une perturbation dans un réseau (cascade indépendante)."""

from __future__ import annotations

import networkx as nx
import numpy as np

FICHE = {
    "id": "propagation-reseau", "numero": 6, "auteur": "modelisation",
    "titre": "Propagation d'une perturbation dans un réseau",
    "sous_titre": "Un seuil invisible sépare l'incident local de la panne générale",
    "probleme": "Un réseau de 300 éléments (services, fournisseurs, personnes) : chacun dépend de quelques voisins. "
                "Un élément tombe en panne ; chaque voisin a une certaine probabilité d'être entraîné à son tour.\n\n"
                "Si l'on double cette probabilité, la part du réseau touchée double-t-elle ?",
    "prediction": {"question": "Avec 4 voisins en moyenne et 35 % de chances de transmettre, quelle part du réseau est "
                               "touchée en moyenne ?", "type": "nombre", "min": 0, "max": 100, "pas": 1, "unite": "%"},
    "parametres": [
        {"id": "transmission", "libelle": "Probabilité de transmission à un voisin", "min": 0, "max": 1, "pas": 0.01, "defaut": 0.35},
        {"id": "voisins", "libelle": "Voisins en moyenne", "min": 1, "max": 10, "pas": 0.5, "defaut": 4},
        {"id": "structure", "libelle": "Structure du réseau", "defaut": "aleatoire",
         "choix": [{"valeur": "aleatoire", "libelle": "liens au hasard"},
                   {"valeur": "petit_monde", "libelle": "petit monde (voisinage + raccourcis)"},
                   {"valeur": "hubs", "libelle": "quelques centres très connectés"}]},
        {"id": "pannes_initiales", "libelle": "Pannes initiales", "min": 1, "max": 10, "pas": 1, "defaut": 1},
        {"id": "repetitions", "libelle": "Répétitions", "min": 100, "max": 2000, "pas": 100, "defaut": 600},
    ],
    "situations": [
        {"id": "p15", "libelle": "Transmission 15 %", "parametres": {"transmission": 0.15}},
        {"id": "p25", "libelle": "Transmission 25 %", "parametres": {"transmission": 0.25}},
        {"id": "p35", "libelle": "Transmission 35 %", "parametres": {"transmission": 0.35}},
        {"id": "hubs", "libelle": "35 %, réseau à centres", "parametres": {"transmission": 0.35, "structure": "hubs"}},
    ],
    "mecanismes": [
        "Chaque élément touché en touche en moyenne R = (nombre moyen de voisins qui lui restent) × p. "
        "Si R < 1, la cascade s'éteint vite ; si R > 1, elle peut envahir une grande partie du réseau.",
        "Près du seuil, le résultat est bimodal : la plupart des incidents restent minuscules, quelques-uns deviennent "
        "énormes. La moyenne décrit mal ce qui arrive.",
        "Les réseaux à centres très connectés ont un seuil plus bas : toucher un centre suffit à tout propager.",
    ],
    "limites": ["Transmission indépendante d'un lien à l'autre, sans délai ni réparation.",
                "Réseau figé et non orienté ; les dépendances réelles sont souvent asymétriques.",
                "Un seul réseau tiré par graine : un autre tirage donne un seuil un peu différent."],
    "application": "Dans une organisation ou une chaîne d'approvisionnement, réduire un peu la probabilité de transmission "
                   "(tampons, redondance, coupe-feu) peut faire passer sous le seuil et changer radicalement le risque.",
    "references": [],
    "comparaison_graphique": None,
}


def construire(structure: str, n: int, k: float, rng: np.random.Generator) -> nx.Graph:
    s = int(rng.integers(0, 2**31 - 1))
    if structure == "petit_monde":
        return nx.watts_strogatz_graph(n, max(2, int(round(k / 2)) * 2), 0.1, seed=s)
    if structure == "hubs":
        return nx.barabasi_albert_graph(n, max(1, int(round(k / 2))), seed=s)
    return nx.gnp_random_graph(n, k / (n - 1), seed=s)


def cascades(G: nx.Graph, p: float, graines: int, rep: int, rng: np.random.Generator) -> np.ndarray:
    voisins = [list(G.neighbors(i)) for i in range(G.number_of_nodes())]
    n = G.number_of_nodes()
    tailles = np.empty(rep)
    for r in range(rep):
        touche = np.zeros(n, bool)
        front = list(rng.choice(n, size=graines, replace=False))
        touche[front] = True
        while front:
            nouveau = []
            for u in front:
                for v in voisins[u]:
                    if not touche[v] and rng.random() < p:
                        touche[v] = True
                        nouveau.append(v)
            front = nouveau
        tailles[r] = touche.sum() / n
    return tailles


def simuler(p: dict, graine: int) -> dict:
    rng = np.random.default_rng(graine)
    n = 300
    G = construire(p["structure"], n, p["voisins"], rng)
    rep = p["repetitions"]
    t = cascades(G, p["transmission"], p["pannes_initiales"], rep, rng)
    deg = np.array([d for _, d in G.degree()])
    # seuil d'une approximation par processus de branchement : p·(E[k²] − E[k]) / E[k] = 1
    excess = (np.mean(deg**2) - np.mean(deg)) / max(np.mean(deg), 1e-9)
    seuil = 1 / excess if excess > 0 else float("nan")
    grille = np.round(np.linspace(0, min(1, 3 * seuil if np.isfinite(seuil) else 1), 13), 3)
    courbe = [{"x": float(q), "y": float(100 * cascades(G, float(q), p["pannes_initiales"], 100, rng).mean())} for q in grille]
    return {
        "reponse": round(float(100 * t.mean()), 1),
        "chiffres": [{"libelle": "Part touchée en moyenne", "valeur": round(float(100 * t.mean()), 1), "unite": "%"},
                     {"libelle": "Part touchée, médiane", "valeur": round(float(100 * np.median(t)), 1), "unite": "%"},
                     {"libelle": "Cascades touchant plus de 20 % du réseau", "valeur": round(float(100 * np.mean(t > 0.2)), 1), "unite": "%"},
                     {"libelle": "Seuil approché de transmission", "valeur": round(float(seuil), 3), "unite": ""}],
        "graphiques": [{"type": "courbes", "titre": "Part moyenne touchée selon la transmission",
                        "donnees": {"series": [{"nom": p["structure"], "points": courbe}]},
                        "options": {"axeX": "probabilité de transmission", "axeY": "part touchée (%)", "yZero": True}},
                       {"type": "histogramme", "titre": "Taille des cascades (une barre = une part du réseau)",
                        "donnees": {"valeurs": [float(100 * v) for v in t]},
                        "options": {"axeX": "part du réseau touchée (%)", "classes": 30,
                                    "reperes": [{"x": float(100 * t.mean()), "libelle": "moyenne"}]}}],
        "commentaire": "Près du seuil, l'histogramme a deux bosses : presque rien, ou presque tout.",
        "hypotheses": [f"Réseau de {n} éléments, {G.number_of_edges()} liens ; {rep} cascades simulées."],
        "tirages": rep,
    }
