"""Arbres de décision : calcul à rebours (valeur espérée), politique optimale,
valeur de l'information parfaite sur un nœud de hasard.

Nœud : {"id", "type": "decision"|"hasard"|"terminal", "libelle",
        "enfants": [{"branche": "...", "probabilite": p (hasard), "cout": c, "noeud": {...}}],
        "valeur": v (terminal)}
Le `cout` d'une branche est retranché de la valeur de ce qui suit.
"""

from __future__ import annotations

from typing import Any

EPS = 1e-9


class ErreurArbre(ValueError):
    pass


def a_rebours(noeud: dict[str, Any], chemin: str = "") -> dict[str, Any]:
    t = noeud.get("type")
    nid = noeud.get("id") or chemin or "racine"
    if t == "terminal":
        return {"id": nid, "type": t, "libelle": noeud.get("libelle", ""), "valeur": float(noeud["valeur"])}
    enfants = noeud.get("enfants") or []
    if not enfants:
        raise ErreurArbre(f"Le nœud {nid} n'a pas d'enfant.")
    calc = []
    for k, e in enumerate(enfants):
        sous = a_rebours(e["noeud"], f"{nid}.{k}")
        calc.append({"branche": e.get("branche", str(k)), "probabilite": e.get("probabilite"),
                     "cout": float(e.get("cout", 0.0)), "noeud": sous,
                     "valeur": sous["valeur"] - float(e.get("cout", 0.0))})
    if t == "hasard":
        ps = [c["probabilite"] for c in calc]
        if any(p is None or p < 0 for p in ps) or abs(sum(ps) - 1) > 1e-6:
            raise ErreurArbre(f"Les probabilités du nœud de hasard {nid} doivent être positives et sommer à 1.")
        v = sum(c["probabilite"] * c["valeur"] for c in calc)
        return {"id": nid, "type": t, "libelle": noeud.get("libelle", ""), "valeur": v, "enfants": calc}
    if t == "decision":
        m = max(c["valeur"] for c in calc)
        for c in calc:
            c["retenue"] = c["valeur"] >= m - EPS
        return {"id": nid, "type": t, "libelle": noeud.get("libelle", ""), "valeur": m, "enfants": calc}
    raise ErreurArbre(f"Type de nœud inconnu : {t!r}.")


def politique(calc: dict[str, Any]) -> list[dict[str, Any]]:
    """Liste des choix retenus à chaque nœud de décision atteignable."""
    sortie = []
    if calc["type"] == "decision":
        sortie.append({"noeud": calc["id"], "libelle": calc["libelle"],
                       "choix": [c["branche"] for c in calc["enfants"] if c.get("retenue")]})
        for c in calc["enfants"]:
            if c.get("retenue"):
                sortie += politique(c["noeud"])
    elif calc["type"] == "hasard":
        for c in calc["enfants"]:
            sortie += politique(c["noeud"])
    return sortie


def evaluer(arbre: dict[str, Any]) -> dict[str, Any]:
    racine = arbre.get("racine", arbre)
    calc = a_rebours(racine)
    return {
        "resultat": {"arbre": calc, "valeur": calc["valeur"], "politique": politique(calc)},
        "hypotheses": ["Calcul à rebours : à chaque nœud de hasard, moyenne pondérée par les probabilités ; "
                       "à chaque nœud de décision, on retient la branche de plus grande valeur espérée.",
                       "Neutralité face au risque : une option risquée et une option sûre de même espérance se valent ici."],
        "limites": ["L'arbre ne contient que les branches imaginées : l'imprévu n'y figure pas.",
                    "Les probabilités et les valeurs terminales sont des hypothèses ; vérifier leur sensibilité."],
        "avertissements": [],
    }
