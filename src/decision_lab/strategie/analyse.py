"""Analyses d'un document `strategie`.

Structure (toutes les clés sont facultatives sauf `etapes`) :
{
  "objectif_lointain": "...", "horizon_mois": 60,
  "objectifs": [{"id", "libelle", "parent": id|null, "echeance_mois": 60, "critere_reussite": "..."}],
  "capacites": [{"id", "libelle", "niveau_actuel": 1, "niveau_requis": 4, "prerequis": [ids de capacités]}],
  "etapes": [{"id", "libelle", "type": "action|decision|jalon", "duree_mois": 3, "pas_avant_mois": 0,
              "heures": 120, "euros": 1500, "requiert": [ids d'étapes], "apporte": {"capacite": 1},
              "reversible": true, "condition_abandon": "...", "reevaluation_mois": 6, "objectif": id}],
  "trajectoires": [{"id", "libelle", "etapes": [ids], "description"}],
  "ressources": {"heures_par_mois": 60, "budget_euros": 20000},
  "scenarios": [{"id", "libelle"}], "probabilites": [...],
  "evaluations": {"trajectoire": {"scenario": valeur}},
  "flexibilite": {"tronc_commun": [ids], "point_de_choix_mois": 12, "revelation": 0.7, "cout_attente": 3,
                  "trajectoires": [ids]}
}
"""

from __future__ import annotations

from typing import Any

import networkx as nx
import numpy as np

from decision_lab.decision import incertitude

EPS = 1e-9
HORIZONS = [(6, "6 mois"), (12, "1 an"), (36, "3 ans"), (60, "5 ans")]


class ErreurStrategie(ValueError):
    pass


# ----------------------------------------------------------------------------- décomposition
def decomposition(doc: dict[str, Any]) -> dict[str, Any]:
    objs = doc.get("objectifs", [])
    ids = {o["id"] for o in objs}
    G = nx.DiGraph()
    for o in objs:
        G.add_node(o["id"])
        if o.get("parent"):
            if o["parent"] not in ids:
                raise ErreurStrategie(f"Objectif {o['id']} : parent inconnu {o['parent']}.")
            G.add_edge(o["parent"], o["id"])
    if not nx.is_directed_acyclic_graph(G):
        raise ErreurStrategie("La décomposition des objectifs contient un cycle.")
    racines = [n for n in G if G.in_degree(n) == 0]
    etapes_par_obj: dict[str, list[str]] = {}
    for e in doc.get("etapes", []):
        if e.get("objectif"):
            etapes_par_obj.setdefault(e["objectif"], []).append(e["id"])
    sans_etape = [o["id"] for o in objs if G.out_degree(o["id"]) == 0 and not etapes_par_obj.get(o["id"])]
    avert = []
    if sans_etape:
        avert.append("Sous-objectifs sans aucune étape qui y contribue : " + ", ".join(sans_etape)
                     + ". Sont-ils vraiment poursuivis ?")
    echeance_incoh = []
    par_id = {o["id"]: o for o in objs}
    for a, b in G.edges:
        ea, eb = par_id[a].get("echeance_mois"), par_id[b].get("echeance_mois")
        if ea is not None and eb is not None and eb > ea:
            echeance_incoh.append(f"« {par_id[b]['libelle']} » ({eb} mois) est prévu après son objectif parent "
                                  f"« {par_id[a]['libelle']} » ({ea} mois).")
    return {"racines": racines, "profondeur": {n: nx.shortest_path_length(G, r, n) for r in racines for n in nx.descendants(G, r) | {r}},
            "etapes_par_objectif": etapes_par_obj, "avertissements": avert + echeance_incoh}


# ----------------------------------------------------------------------------- graphe des étapes
def graphe_etapes(doc: dict[str, Any]) -> nx.DiGraph:
    G = nx.DiGraph()
    ids = {e["id"] for e in doc.get("etapes", [])}
    for e in doc.get("etapes", []):
        G.add_node(e["id"], **e)
    for e in doc.get("etapes", []):
        for r in e.get("requiert", []) or []:
            if r not in ids:
                raise ErreurStrategie(f"Étape {e['id']} : prérequis inconnu {r}.")
            G.add_edge(r, e["id"])
    if not nx.is_directed_acyclic_graph(G):
        cycle = nx.find_cycle(G)
        raise ErreurStrategie("Dépendances circulaires entre étapes : " + " → ".join(a for a, _ in cycle) + ".")
    return G


def planification(doc: dict[str, Any], G: nx.DiGraph) -> dict[str, Any]:
    """Méthode du chemin critique : au plus tôt (vers l'avant), au plus tard (à rebours depuis l'échéance)."""
    echeance = float(doc.get("horizon_mois") or max([o.get("echeance_mois", 0) for o in doc.get("objectifs", [])] + [60]))
    ordre = list(nx.topological_sort(G))
    tot, tard = {}, {}
    for n in ordre:
        d = G.nodes[n]
        debut = max([tot[p] + float(G.nodes[p].get("duree_mois", 0)) for p in G.predecessors(n)] + [float(d.get("pas_avant_mois", 0) or 0)])
        tot[n] = debut
    for n in reversed(ordre):
        d = float(G.nodes[n].get("duree_mois", 0))
        fin = min([tard[s] for s in G.successors(n)] + [echeance])
        tard[n] = fin - d
    fin_min = max((tot[n] + float(G.nodes[n].get("duree_mois", 0)) for n in G), default=0.0)
    etapes = []
    for n in ordre:
        marge = tard[n] - tot[n]
        etapes.append({"id": n, "libelle": G.nodes[n].get("libelle", n), "debut_au_plus_tot": tot[n],
                       "debut_au_plus_tard": tard[n], "fin_au_plus_tot": tot[n] + float(G.nodes[n].get("duree_mois", 0)),
                       "marge": marge, "critique": abs(marge) < 1e-6, "impossible": marge < -1e-6})
    # Chemin critique : plus long chemin en durée.
    chemin = []
    if G.number_of_nodes():
        H = G.copy()
        for a, b in H.edges:
            H.edges[a, b]["w"] = float(H.nodes[a].get("duree_mois", 0))
        chemin = nx.dag_longest_path(H, weight="w")
    avert = []
    if fin_min > echeance + EPS:
        avert.append(f"Même en commençant chaque étape au plus tôt, la dernière se termine au mois {fin_min:g}, "
                     f"après l'échéance ({echeance:g}). Il faut raccourcir, paralléliser ou renoncer à une étape.")
    return {"echeance_mois": echeance, "fin_au_plus_tot": fin_min, "etapes": etapes, "chemin_critique": chemin,
            "avertissements": avert}


def charge(doc: dict[str, Any], G: nx.DiGraph, plan: dict[str, Any], etapes_incluses: list[str] | None = None) -> dict[str, Any]:
    """Charge mensuelle (heures réparties uniformément sur la durée, au plus tôt) et dépenses cumulées."""
    h = int(np.ceil(max(plan["echeance_mois"], plan["fin_au_plus_tot"])))
    heures = np.zeros(h + 1)
    euros = np.zeros(h + 1)
    debut = {e["id"]: e["debut_au_plus_tot"] for e in plan["etapes"]}
    for n in G:
        if etapes_incluses is not None and n not in etapes_incluses:
            continue
        d = G.nodes[n]
        duree = max(float(d.get("duree_mois", 0)), 1.0)
        m0 = int(np.floor(debut[n]))
        m1 = min(int(np.ceil(debut[n] + duree)), h + 1)
        if m1 > m0:
            heures[m0:m1] += float(d.get("heures", 0)) / (m1 - m0)
        if m0 <= h:
            euros[m0] += float(d.get("euros", 0))
    cap = (doc.get("ressources") or {}).get("heures_par_mois")
    budget = (doc.get("ressources") or {}).get("budget_euros")
    depasse = [int(m) for m in np.flatnonzero(heures > cap + EPS)] if cap else []
    return {"heures_par_mois": heures.tolist(), "capacite_heures": cap, "mois_en_surcharge": depasse,
            "euros_cumules": np.cumsum(euros).tolist(), "budget_euros": budget,
            "budget_depasse": bool(budget is not None and euros.sum() > budget + EPS), "total_euros": float(euros.sum()),
            "total_heures": float(heures.sum())}


def capacites_par_horizon(doc: dict[str, Any], G: nx.DiGraph, plan: dict[str, Any]) -> list[dict[str, Any]]:
    """Pour chaque trajectoire : niveau atteint de chaque capacité à 6 mois, 1 an, 3 ans, 5 ans
    (en supposant chaque étape faite au plus tôt et réussie)."""
    fin = {e["id"]: e["fin_au_plus_tot"] for e in plan["etapes"]}
    caps = doc.get("capacites", [])
    sortie = []
    for t in doc.get("trajectoires", []):
        lignes = []
        for mois, lib in HORIZONS:
            niveaux = {}
            for c in caps:
                v = float(c.get("niveau_actuel", 0))
                for n in t.get("etapes", []):
                    if n in G and fin[n] <= mois + EPS:
                        v += float((G.nodes[n].get("apporte") or {}).get(c["id"], 0))
                niveaux[c["id"]] = v
            manques = [c["id"] for c in caps if c.get("niveau_requis") is not None and niveaux[c["id"]] < float(c["niveau_requis"]) - EPS]
            faites = [n for n in t.get("etapes", []) if n in G and fin[n] <= mois + EPS]
            lignes.append({"mois": mois, "libelle": lib, "niveaux": niveaux, "manques": manques, "etapes_faites": faites})
        sortie.append({"trajectoire": t["id"], "libelle": t.get("libelle", t["id"]), "horizons": lignes})
    return sortie


def graphe_capacites(doc: dict[str, Any]) -> dict[str, Any]:
    caps = doc.get("capacites", [])
    G = nx.DiGraph()
    for c in caps:
        G.add_node(c["id"])
        for p in c.get("prerequis", []) or []:
            G.add_edge(p, c["id"])
    if not nx.is_directed_acyclic_graph(G):
        raise ErreurStrategie("Dépendances circulaires entre capacités.")
    return {"ordre": list(nx.topological_sort(G)),
            "fondatrices": sorted((n for n in G if G.out_degree(n) > 0), key=lambda n: -len(nx.descendants(G, n))),
            "descendants": {n: sorted(nx.descendants(G, n)) for n in G},
            "ecarts": {c["id"]: float(c.get("niveau_requis", 0)) - float(c.get("niveau_actuel", 0)) for c in caps}}


# ----------------------------------------------------------------------------- optionalité
def optionalite(doc: dict[str, Any], G: nx.DiGraph, valeurs_esperees: dict[str, float] | None) -> list[dict[str, Any]]:
    """Pour chaque étape : combien de trajectoires la contiennent (elle les garde accessibles),
    combien d'étapes en dépendent (ce qu'elle « ouvre »), et la meilleure valeur encore accessible."""
    trajs = doc.get("trajectoires", [])
    sortie = []
    for n in G:
        contient = [t["id"] for t in trajs if n in t.get("etapes", [])]
        vals = [valeurs_esperees[t] for t in contient if valeurs_esperees and t in valeurs_esperees]
        sortie.append({
            "id": n, "libelle": G.nodes[n].get("libelle", n), "reversible": G.nodes[n].get("reversible", True),
            "trajectoires_accessibles": contient, "nb_trajectoires": len(contient),
            "ouvre": sorted(nx.descendants(G, n)), "nb_ouvre": len(nx.descendants(G, n)),
            "meilleure_valeur_accessible": max(vals) if vals else None,
            "charniere": len(contient) >= max(2, int(np.ceil(0.75 * len(trajs)))),
        })
    return sortie


# ----------------------------------------------------------------------------- robustesse
def robustesse(doc: dict[str, Any]) -> dict[str, Any] | None:
    trajs = doc.get("trajectoires", [])
    sc = doc.get("scenarios", [])
    ev = doc.get("evaluations", {})
    if not trajs or not sc or not ev:
        return None
    ids = [t["id"] for t in trajs if t["id"] in ev]
    G = [[float(ev[t].get(s["id"], np.nan)) for s in sc] for t in ids]
    if np.isnan(np.array(G)).any():
        raise ErreurStrategie("Évaluations trajectoires × scénarios incomplètes.")
    table = {"options": ids, "scenarios": [s["id"] for s in sc], "gains": G, "probabilites": doc.get("probabilites")}
    r = incertitude.criteres_classiques(table)["resultat"]
    Ga = np.array(G)
    optimisees = []
    for k, s in enumerate(sc):
        best = [int(i) for i in np.flatnonzero(np.abs(Ga[:, k] - Ga[:, k].max()) < 1e-9)]
        for i in best:
            autres = [j for j in range(len(sc)) if j != k]
            optimisees.append({"scenario": s["id"], "trajectoire": ids[i],
                               "regret_ailleurs": {sc[j]["id"]: float(Ga[:, j].max() - Ga[i, j]) for j in autres},
                               "regret_max": float(max((Ga[:, j].max() - Ga[i, j] for j in autres), default=0.0))})
    res = {"table": table, "criteres": r, "optimisees": optimisees,
           "robuste_regret": [ids[i] for i in r["regret"]["retenues"]],
           "robuste_maximin": [ids[i] for i in r["maximin"]["retenues"]]}
    if r.get("valeur_esperee"):
        ve = r["valeur_esperee"]["valeurs"]
        res["cout_opportunite"] = {t: float(max(v for j, v in enumerate(ve) if j != i)) - ve[i] if len(ve) > 1 else 0.0
                                   for i, t in enumerate(ids)}
    flex = doc.get("flexibilite")
    if flex and doc.get("probabilites"):
        sous = [t for t in flex.get("trajectoires", ids) if t in ids]
        sub = {"options": sous, "scenarios": table["scenarios"], "gains": [G[ids.index(t)] for t in sous],
               "probabilites": doc["probabilites"], "cout_attente": flex.get("cout_attente", 0.0),
               "revelation": flex.get("revelation", 1.0)}
        va = incertitude.valeur_attente(sub)["resultat"]
        res["valeur_option"] = {**va, "tronc_commun": flex.get("tronc_commun", []),
                                "point_de_choix_mois": flex.get("point_de_choix_mois"), "trajectoires": sous}
    return res


# ----------------------------------------------------------------------------- tout en un
def analyser(doc: dict[str, Any]) -> dict[str, Any]:
    if "contenu" in doc and "etapes" not in doc:
        doc = doc["contenu"]
    if not doc.get("etapes"):
        raise ErreurStrategie("Une stratégie demande au moins une étape.")
    ids_e = {e["id"] for e in doc["etapes"]}
    for t in doc.get("trajectoires", []):
        inconnues = [n for n in t.get("etapes", []) if n not in ids_e]
        if inconnues:
            raise ErreurStrategie(f"Trajectoire {t['id']} : étapes inconnues {inconnues}.")
    G = graphe_etapes(doc)
    plan = planification(doc, G)
    rob = robustesse(doc)
    ve = None
    if rob and rob["criteres"].get("valeur_esperee"):
        ve = dict(zip(rob["table"]["options"], rob["criteres"]["valeur_esperee"]["valeurs"]))
    avert = list(plan["avertissements"])
    # Trajectoires incomplètes : une étape dont un prérequis n'est pas dans la trajectoire.
    trous = []
    for t in doc.get("trajectoires", []):
        dedans = set(t.get("etapes", []))
        for n in dedans:
            manquants = [p for p in nx.ancestors(G, n) if p not in dedans]
            if manquants:
                trous.append(f"« {t.get('libelle', t['id'])} » contient « {G.nodes[n].get('libelle', n)} » "
                             f"sans ses prérequis : {', '.join(sorted(manquants))}.")
    avert += trous
    charges = {t["id"]: charge(doc, G, plan, t.get("etapes", [])) for t in doc.get("trajectoires", [])}
    noms = {t["id"]: t.get("libelle", t["id"]) for t in doc.get("trajectoires", [])}
    for tid, c in charges.items():
        if c["mois_en_surcharge"]:
            avert.append(f"« {noms[tid]} » : charge supérieure aux heures disponibles pendant "
                         f"{len(c['mois_en_surcharge'])} mois (au plus tôt).")
        if c["budget_depasse"]:
            avert.append(f"« {noms[tid]} » : budget dépassé ({c['total_euros']:.0f} € pour {c['budget_euros']:.0f} €).")
    decisions = [{"id": n, "libelle": G.nodes[n].get("libelle", n), "depend_de": sorted(a for a in nx.ancestors(G, n) if G.nodes[a].get("type") == "decision"),
                  "reversible": G.nodes[n].get("reversible", True), "condition_abandon": G.nodes[n].get("condition_abandon")}
                 for n in G if G.nodes[n].get("type") == "decision"]
    reevaluations = sorted([{"id": n, "libelle": G.nodes[n].get("libelle", n), "mois": G.nodes[n]["reevaluation_mois"],
                             "condition_abandon": G.nodes[n].get("condition_abandon")}
                            for n in G if G.nodes[n].get("reevaluation_mois") is not None], key=lambda x: x["mois"])
    dec = decomposition(doc) if doc.get("objectifs") else None
    if dec:
        avert += dec["avertissements"]
    return {
        "resultat": {
            "decomposition": dec,
            "capacites": graphe_capacites(doc) if doc.get("capacites") else None,
            "planification": plan,
            "liens": [{"source": a, "cible": b} for a, b in G.edges],
            "charges": charges,
            "horizons": capacites_par_horizon(doc, G, plan),
            "optionalite": optionalite(doc, G, ve),
            "decisions": decisions,
            "reevaluations": reevaluations,
            "robustesse": rob,
        },
        "hypotheses": [
            "Planification : chaque étape commence dès que ses prérequis sont terminés (au plus tôt) ; le « au plus tard » "
            "est calculé à rebours depuis l'échéance. Les durées sont supposées connues.",
            "Charge : heures réparties uniformément sur la durée de chaque étape.",
            "Capacités : chaque étape terminée apporte les niveaux prévus (réussite supposée).",
            "Une étape « charnière » appartient à au moins trois quarts des trajectoires : la faire ne ferme presque rien.",
        ],
        "limites": [
            "Les durées réelles dépassent souvent les durées prévues : une marge nulle signifie un retard presque certain.",
            "Les valeurs trajectoires × scénarios sont des jugements : la comparaison robuste / optimisée en hérite.",
            "Cinq ans, c'est long : de nouvelles options apparaîtront, que ce modèle ne peut pas contenir.",
        ],
        "avertissements": avert,
    }
