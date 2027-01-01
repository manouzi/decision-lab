"""Analyse structurelle d'une carte de système (contrat §4), avec NetworkX.

Tout ce qui est calculé ici porte sur le *dessin* : des liens supposés. Une boucle,
un goulot, un levier repérés sont des pistes à examiner, jamais des preuves.
"""

from __future__ import annotations

import itertools
from typing import Any

import networkx as nx

MAX_NOEUDS = 300
MAX_LIENS = 1500
MAX_BOUCLES = 200
LONGUEUR_MAX_BOUCLE = 8
LONGUEUR_MAX_CHEMIN = 4

_SEMAINES = {"heures": 1 / 168, "jours": 1 / 7, "semaines": 1.0, "mois": 52 / 12, "annees": 52.0, "ans": 52.0}
_ORDRE_STATUT = ["intuition", "hypothese", "incertain", "observation", "demontre", "fait"]

RAPPEL = "Un lien dessiné n'est pas une preuve de causalité : l'analyse porte sur le dessin, pas sur le monde."

LIMITES = {
    "boucles": [
        "Une boucle n'agit que si chacun de ses liens existe réellement et avec la polarité indiquée.",
        "Le type R/B ne dit rien de la force de la boucle : une boucle amplificatrice faible peut être dominée "
        "par une stabilisatrice forte.",
        "Les boucles qui se croisent interagissent ; leur effet combiné ne se lit pas boucle par boucle.",
        f"Seules les boucles d'au plus {LONGUEUR_MAX_BOUCLE} éléments sont recherchées (au plus {MAX_BOUCLES}).",
    ],
    "dependances": [
        "« Critique » signifie : sur le dessin, retirer cet élément coupe des chemins vers un objectif. "
        "Des chemins oubliés sur la carte peuvent exister dans la réalité.",
    ],
    "goulots": [
        "La centralité d'intermédiarité compte les plus courts chemins qui passent par un élément ; elle ignore "
        "l'intensité et la capacité réelles des liens.",
        "Un élément central sur une carte détaillée d'un côté et sommaire de l'autre est un artefact du dessin.",
    ],
    "effets_indirects": [
        "La polarité d'un chemin est le produit des polarités : elle ne dit rien de l'ampleur ni du délai de l'effet.",
        "Plusieurs chemins de signes opposés rendent l'effet net indéterminé sans modèle quantitatif.",
        f"Chemins recherchés jusqu'à {LONGUEUR_MAX_CHEMIN} liens.",
    ],
    "leviers": [
        "Un levier candidat est un élément structurellement bien placé (dans plusieurs boucles, central). "
        "Rien ne garantit qu'on puisse le modifier, ni que le modifier soit souhaitable.",
        "Le score est une heuristique de classement, pas une mesure d'efficacité.",
    ],
}


class ErreurCarte(ValueError):
    pass


def _delai_semaines(delai: Any) -> float | None:
    if not isinstance(delai, dict) or delai.get("valeur") in (None, ""):
        return None
    try:
        v = float(delai["valeur"])
    except (TypeError, ValueError):
        return None
    return v * _SEMAINES.get(str(delai.get("unite", "semaines")).lower(), 1.0)


def _polarite(p: Any) -> int:
    try:
        p = int(p)
    except (TypeError, ValueError):
        return 0
    return 1 if p > 0 else -1 if p < 0 else 0


def _plus_fragile(statuts: list[str | None]) -> str | None:
    connus = [s for s in statuts if s in _ORDRE_STATUT]
    return min(connus, key=_ORDRE_STATUT.index) if connus else None


def graphe(carte: dict[str, Any]) -> tuple[nx.MultiDiGraph, list[str]]:
    noeuds = carte.get("noeuds") or []
    liens = carte.get("liens") or []
    if len(noeuds) > MAX_NOEUDS or len(liens) > MAX_LIENS:
        raise ErreurCarte(f"carte trop grande (au plus {MAX_NOEUDS} éléments et {MAX_LIENS} liens)")
    G = nx.MultiDiGraph()
    avert = []
    for n in noeuds:
        if "id" not in n:
            raise ErreurCarte("élément sans identifiant")
        G.add_node(n["id"], libelle=n.get("libelle") or n["id"], type=n.get("type"), statut=n.get("statut"))
    for i, l in enumerate(liens):
        s, c = l.get("source"), l.get("cible")
        if s not in G or c not in G:
            avert.append(f"Lien {l.get('id', i)} ignoré : extrémité inconnue.")
            continue
        G.add_edge(s, c, key=l.get("id", f"l{i}"), id=l.get("id", f"l{i}"), polarite=_polarite(l.get("polarite")),
                   delai=_delai_semaines(l.get("delai")), statut=l.get("statut"), type=l.get("type"),
                   confiance=l.get("confiance"))
    return G, avert


def _simple(G: nx.MultiDiGraph) -> nx.DiGraph:
    """Graphe simple : entre deux éléments, un seul arc (polarité inconnue si les liens parallèles divergent)."""
    D = nx.DiGraph()
    D.add_nodes_from(G.nodes(data=True))
    for u, v, d in G.edges(data=True):
        if D.has_edge(u, v):
            e = D[u][v]
            if e["polarite"] != d["polarite"]:
                e["polarite"] = 0
            e["ids"].append(d["id"])
            e["statuts"].append(d["statut"])
            if d["delai"] is not None:
                e["delai"] = max(e["delai"] or 0, d["delai"])
        else:
            D.add_edge(u, v, polarite=d["polarite"], ids=[d["id"]], statuts=[d["statut"]], delai=d["delai"])
    return D


def boucles(D: nx.DiGraph) -> tuple[list[dict[str, Any]], bool]:
    sortie, tronque = [], False
    for cycle in nx.simple_cycles(D, length_bound=LONGUEUR_MAX_BOUCLE):
        if len(sortie) >= MAX_BOUCLES:
            tronque = True
            break
        # rotation canonique : commencer par le plus petit identifiant (sortie stable)
        k = cycle.index(min(cycle))
        cycle = cycle[k:] + cycle[:k]
        arcs = [(cycle[i], cycle[(i + 1) % len(cycle)]) for i in range(len(cycle))]
        pol = [D[u][v]["polarite"] for u, v in arcs]
        if 0 in pol:
            nature = "inconnue"
        else:
            prod = 1
            for p in pol:
                prod *= p
            nature = "R" if prod > 0 else "B"
        delais = [D[u][v]["delai"] for u, v in arcs]
        statuts = [s for u, v in arcs for s in D[u][v]["statuts"]]
        sortie.append({
            "noeuds": cycle, "libelles": [D.nodes[n]["libelle"] for n in cycle],
            "liens": [i for u, v in arcs for i in D[u][v]["ids"]],
            "polarites": pol, "type": nature, "longueur": len(cycle),
            "nb_negatifs": sum(1 for p in pol if p < 0),
            "delai_total": round(sum(d for d in delais if d is not None), 3) if any(d is not None for d in delais) else None,
            "delais_manquants": sum(1 for d in delais if d is None),
            "statut_plus_fragile": _plus_fragile(statuts),
            "explication": {
                "R": "Amplificatrice : un nombre pair de liens de sens opposé ; un changement se renforce en faisant le tour.",
                "B": "Stabilisatrice : un nombre impair de liens de sens opposé ; un changement se corrige en faisant le tour.",
                "inconnue": "Au moins une polarité manque : impossible de dire si la boucle amplifie ou stabilise.",
            }[nature],
        })
    sortie.sort(key=lambda b: (b["longueur"], b["noeuds"]))
    return sortie, tronque


def dependances_critiques(D: nx.DiGraph) -> list[dict[str, Any]]:
    objectifs = [n for n, d in D.nodes(data=True) if d.get("type") == "objectif"]
    if not objectifs:
        objectifs = [n for n in D if D.out_degree(n) == 0]
    paires = [(s, o) for s in D for o in objectifs if s != o and nx.has_path(D, s, o)]
    sortie = []
    for n in D:
        if n in objectifs:
            continue
        H = D.copy()
        H.remove_node(n)
        coupees = [(s, o) for s, o in paires if s != n and not nx.has_path(H, s, o)]
        if coupees:
            sortie.append({
                "noeud": n, "libelle": D.nodes[n]["libelle"], "paires_coupees": len(coupees),
                "objectifs_touches": sorted({D.nodes[o]["libelle"] for _, o in coupees}),
                "exemples": [[D.nodes[s]["libelle"], D.nodes[o]["libelle"]] for s, o in coupees[:3]],
            })
    sortie.sort(key=lambda d: (-d["paires_coupees"], d["libelle"]))
    return sortie


def goulots(D: nx.DiGraph, n: int = 6) -> list[dict[str, Any]]:
    if D.number_of_nodes() < 3:
        return []
    bc = nx.betweenness_centrality(D, normalized=True)
    tri = sorted(((v, k) for k, v in bc.items() if v > 0), key=lambda x: (-x[0], x[1]))[:n]
    return [{"noeud": k, "libelle": D.nodes[k]["libelle"], "intermediarite": round(v, 4),
             "entrees": D.in_degree(k), "sorties": D.out_degree(k)} for v, k in tri]


def effets_indirects(D: nx.DiGraph, max_par_source: int = 8) -> list[dict[str, Any]]:
    sortie = []
    for s in D:
        cibles: dict[str, list[list[str]]] = {}
        for t in D:
            if t == s:
                continue
            chemins = [p for p in nx.all_simple_paths(D, s, t, cutoff=LONGUEUR_MAX_CHEMIN) if len(p) >= 3]
            if chemins:
                cibles[t] = chemins[:50]
        for t, chemins in cibles.items():
            signes = set()
            for p in chemins:
                prod = 1
                for u, v in itertools.pairwise(p):
                    prod *= D[u][v]["polarite"]
                signes.add(prod)
            if 0 in signes:
                pol: Any = "inconnue"
            elif len(signes) > 1:
                pol = "ambigue"
            else:
                pol = signes.pop()
            sortie.append({"source": s, "cible": t, "libelle_source": D.nodes[s]["libelle"],
                           "libelle_cible": D.nodes[t]["libelle"], "nb_chemins": len(chemins),
                           "lien_direct": D.has_edge(s, t), "polarite": pol,
                           "exemple": [D.nodes[n]["libelle"] for n in min(chemins, key=len)]})
    # Les plus instructifs d'abord : sans lien direct, puis ambigus, puis nombreux chemins.
    sortie.sort(key=lambda e: (e["lien_direct"], e["polarite"] != "ambigue", -e["nb_chemins"], e["libelle_source"]))
    par_source: dict[str, int] = {}
    garde = []
    for e in sortie:
        if par_source.get(e["source"], 0) < max_par_source:
            garde.append(e)
            par_source[e["source"]] = par_source.get(e["source"], 0) + 1
    return garde


def leviers(D: nx.DiGraph, lst_boucles: list[dict[str, Any]], lst_goulots: list[dict[str, Any]], n: int = 5):
    dans = {k: 0 for k in D}
    for b in lst_boucles:
        for k in b["noeuds"]:
            dans[k] += 1
    bc = {g["noeud"]: g["intermediarite"] for g in lst_goulots}
    maxb = max(dans.values()) if dans and max(dans.values()) > 0 else 1
    maxs = max((D.out_degree(k) for k in D), default=1) or 1
    scores = []
    for k in D:
        if dans[k] == 0 and D.out_degree(k) == 0:
            continue
        sc = 0.5 * dans[k] / maxb + 0.3 * bc.get(k, 0) / (max(bc.values()) if bc else 1) + 0.2 * D.out_degree(k) / maxs
        raisons = []
        if dans[k]:
            raisons.append(f"dans {dans[k]} boucle(s)")
        if bc.get(k):
            raisons.append("sur beaucoup de chemins")
        if D.out_degree(k) >= 2:
            raisons.append(f"influence {D.out_degree(k)} éléments")
        scores.append({"noeud": k, "libelle": D.nodes[k]["libelle"], "score": round(sc, 3), "raisons": raisons,
                       "type": D.nodes[k].get("type")})
    scores.sort(key=lambda x: (-x["score"], x["libelle"]))
    return scores[:n]


def analyser(carte: dict[str, Any]) -> dict[str, Any]:
    G, avert = graphe(carte)
    D = _simple(G)
    lst_b, tronque = boucles(D)
    if tronque:
        avert.append(f"Plus de {MAX_BOUCLES} boucles : liste tronquée.")
    lst_g = goulots(D)
    statuts = [d.get("statut") for _, _, d in G.edges(data=True)]
    fragile = _plus_fragile(statuts)
    ref = None
    if fragile:
        ref = next(d["id"] for _, _, d in G.edges(data=True) if d.get("statut") == fragile)
    isoles = [D.nodes[k]["libelle"] for k in D if D.degree(k) == 0]
    if isoles:
        avert.append("Éléments sans aucun lien : " + ", ".join(isoles))
    sans_pol = sum(1 for _, _, d in G.edges(data=True) if d["polarite"] == 0)
    if sans_pol:
        avert.append(f"{sans_pol} lien(s) sans polarité : les boucles qui les traversent sont de nature inconnue.")
    return {
        "resultat": {
            "boucles": lst_b,
            "dependances_critiques": dependances_critiques(D),
            "goulots": lst_g,
            "effets_indirects": effets_indirects(D),
            "leviers": leviers(D, lst_b, lst_g),
            "statistiques": {"noeuds": G.number_of_nodes(), "liens": G.number_of_edges(),
                             "boucles_R": sum(b["type"] == "R" for b in lst_b),
                             "boucles_B": sum(b["type"] == "B" for b in lst_b),
                             "boucles_inconnues": sum(b["type"] == "inconnue" for b in lst_b)},
            "limites_par_mecanisme": LIMITES,
            "rappel": RAPPEL,
        },
        "hypotheses": ["Chaque lien dessiné est pris tel quel (existence, sens, polarité).",
                       "Les liens parallèles de polarités différentes sont traités comme de polarité inconnue."],
        "limites": [RAPPEL, "Analyse purement structurelle : ni intensité, ni délai, ni non-linéarité ne sont simulés."],
        "avertissements": avert,
        **({"maillon_faible": {"ref": ref, "statut": fragile}} if fragile else {}),
    }
