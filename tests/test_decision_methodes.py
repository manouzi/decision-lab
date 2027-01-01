"""Méthodes de décision comparées à des références indépendantes
(formules analytiques, calculs à la main détaillés en commentaire)."""

import copy
import json
import math

import numpy as np
import pytest

from decision_lab import config
from decision_lab.decision import ahp, arbre, cout_benefice, incertitude
from decision_lab.decision import multicritere as mc
from decision_lab.decision.modele import ErreurDecision, lire_probleme


# ----------------------------------------------------------------------------- AHP
def test_ahp_3x3_forme_fermee():
    # Pour une matrice réciproque 3×3 (a12=a, a13=b, a23=c), la valeur propre principale vaut
    # λmax = 1 + (b/(ac))^(1/3) + (ac/b)^(1/3)  (calcul analytique du polynôme caractéristique).
    a, b, c = 3.0, 5.0, 3.0
    M = [[1, a, b], [1 / a, 1, c], [1 / b, 1 / c, 1]]
    r = ahp.ahp(M)["resultat"]
    lam = 1 + (b / (a * c)) ** (1 / 3) + (a * c / b) ** (1 / 3)
    assert r["lambda_max"] == pytest.approx(lam, abs=1e-9)
    assert r["indice_coherence"] == pytest.approx((lam - 3) / 2, abs=1e-9)
    assert r["ratio_coherence"] == pytest.approx((lam - 3) / 2 / 0.58, abs=1e-9)  # IR de Saaty pour n = 3
    assert sum(r["poids"]) == pytest.approx(1)


def test_ahp_matrice_coherente():
    w = np.array([0.4, 0.3, 0.2, 0.1])
    M = w[:, None] / w[None, :]
    r = ahp.ahp(M)["resultat"]
    assert r["poids"] == pytest.approx(list(w), abs=1e-9)
    assert r["ratio_coherence"] == pytest.approx(0, abs=1e-9)


def test_ahp_incoherence_signalee():
    # a > b (9), b > c (9) mais c > a (9) : cycle, incohérence maximale.
    r = ahp.ahp(ahp.matrice_depuis_jugements(["a", "b", "c"], [
        {"a": "a", "b": "b", "valeur": 9}, {"a": "b", "b": "c", "valeur": 9}, {"a": "c", "b": "a", "valeur": 9}]))
    assert r["resultat"]["ratio_coherence"] > 0.1
    assert r["avertissements"]


def test_ahp_refuse_matrice_non_reciproque():
    with pytest.raises(ValueError):
        ahp.ahp([[1, 2], [2, 1]])


# ----------------------------------------------------------------------------- incertitude
TABLE = {"options": ["A", "B", "C"], "scenarios": ["s1", "s2", "s3"],
         "gains": [[50, 20, -15], [30, 25, 10], [10, 10, 10]]}


def test_criteres_classiques_a_la_main():
    r = incertitude.criteres_classiques(TABLE, alpha=0.5)["resultat"]
    assert r["maximin"]["valeurs"] == [-15, 10, 10] and r["maximin"]["retenues"] == [1, 2]
    assert r["maximax"]["retenues"] == [0]
    # Regrets : maxima par scénario (50, 25, 10) ; A : (0,5,25) ; B : (20,0,0) ; C : (40,15,0).
    assert r["regret"]["max"] == [25, 20, 40] and r["regret"]["retenues"] == [1]
    assert r["laplace"]["valeurs"] == pytest.approx([55 / 3, 65 / 3, 10])
    assert r["hurwicz"]["valeurs"] == pytest.approx([17.5, 20, 10])
    # Bascule de Hurwicz entre A et B : 65α − 15 = 20α + 10 → α = 5/9.
    bascules = [s["de"] for s in r["hurwicz"]["bascules"][1:]]
    assert bascules == pytest.approx([5 / 9])


def test_evpi_et_evsi_a_la_main():
    G = np.array([[100, -20], [40, 40]])
    P = np.array([0.5, 0.5])
    # Sans information : max(40, 40) = 40 ; avec information parfaite : 0,5×100 + 0,5×40 = 70.
    assert incertitude.evpi(G, P)["evpi"] == pytest.approx(30)
    # Signal fiable à 80 % : a posteriori (0,8 ; 0,2) → max(76, 40) = 76 ; (0,2 ; 0,8) → max(4, 40) = 40.
    # Valeur avec signal : 0,5×76 + 0,5×40 = 58 → EVSI = 18, efficacité 18/30 = 0,6.
    r = incertitude.evsi(G, P, np.array([[0.8, 0.2], [0.2, 0.8]]))
    assert r["evsi"] == pytest.approx(18)
    assert r["efficacite"] == pytest.approx(0.6)
    assert r["evsi"] <= r["evpi"] + 1e-9


def test_information_inutile_vaut_zero():
    # Une option domine dans tous les scénarios : aucune information ne peut changer le choix.
    d = {"options": ["x", "y"], "scenarios": ["a", "b"], "gains": [[10, 10], [5, 8]], "probabilites": [0.3, 0.7]}
    assert incertitude.information(d)["resultat"]["parfaite"]["evpi"] == pytest.approx(0)


def test_valeur_attente():
    d = {"options": ["x", "y"], "scenarios": ["a", "b"], "gains": [[100, -20], [40, 40]],
         "probabilites": [0.5, 0.5], "cout_attente": 10, "revelation": 1}
    r = incertitude.valeur_attente(d)["resultat"]
    assert r["attendre"] == pytest.approx(60) and r["valeur_attente"] == pytest.approx(20)
    assert r["cout_attente_seuil"] == pytest.approx(30)


def test_probabilites_invalides():
    with pytest.raises(ValueError):
        incertitude.criteres_classiques({**TABLE, "probabilites": [0.5, 0.5, 0.5]})


# ----------------------------------------------------------------------------- arbre
def test_arbre_a_rebours():
    # Lancer (coût 10) : 0,6 × 100 + 0,4 × (−50) = 40 → 30 net ; ne pas lancer : 0.
    # Étude préalable (coût 5) puis décision : favorable (p=0,5) → lancer vaut 0,9×100+0,1×(−50)−10 = 75 ;
    # défavorable (p=0,5) → lancer vaut 0,3×100+0,7×(−50)−10 = −15 → ne pas lancer (0).
    # Étude : 0,5×75 + 0,5×0 − 5 = 32,5 > 30.
    def lancement(p):
        return {"type": "hasard", "enfants": [
            {"branche": "succès", "probabilite": p, "noeud": {"type": "terminal", "valeur": 100}},
            {"branche": "échec", "probabilite": 1 - p, "noeud": {"type": "terminal", "valeur": -50}}]}

    def choix(p, nid):
        return {"id": nid, "type": "decision", "enfants": [
            {"branche": "lancer", "cout": 10, "noeud": lancement(p)},
            {"branche": "ne pas lancer", "noeud": {"type": "terminal", "valeur": 0}}]}

    racine = {"id": "r", "type": "decision", "enfants": [
        {"branche": "directement", "noeud": choix(0.6, "d")},
        {"branche": "étude", "cout": 5, "noeud": {"type": "hasard", "enfants": [
            {"branche": "favorable", "probabilite": 0.5, "noeud": choix(0.9, "f")},
            {"branche": "défavorable", "probabilite": 0.5, "noeud": choix(0.3, "g")}]}}]}
    r = arbre.evaluer({"racine": racine})["resultat"]
    assert r["valeur"] == pytest.approx(32.5)
    pol = {x["noeud"]: x["choix"] for x in r["politique"]}
    assert pol == {"r": ["étude"], "f": ["lancer"], "g": ["ne pas lancer"]}


def test_arbre_probabilites_incoherentes():
    with pytest.raises(arbre.ErreurArbre):
        arbre.evaluer({"type": "hasard", "enfants": [
            {"probabilite": 0.7, "noeud": {"type": "terminal", "valeur": 1}},
            {"probabilite": 0.7, "noeud": {"type": "terminal", "valeur": 0}}]})


# ----------------------------------------------------------------------------- coût-bénéfice
def test_van_et_tri_a_la_main():
    flux = [-100, 60, 60]
    # −100 + 60/1,1 + 60/1,21 = 4,1322…
    assert cout_benefice.van(flux, 0.10) == pytest.approx(-100 + 60 / 1.1 + 60 / 1.21)
    # x = 1/(1+r) vérifie 60x² + 60x − 100 = 0 → x = (−60 + √27600)/120.
    x = (-60 + math.sqrt(27600)) / 120
    assert cout_benefice.tri(flux) == pytest.approx(1 / x - 1, abs=1e-8)
    r = cout_benefice.analyser({"taux": 0.1, "options": [{"id": "a", "couts": [100], "benefices": [0, 60, 60]}]})
    o = r["resultat"]["options"][0]
    assert o["delai_recuperation"] == 2 and o["ratio_benefice_cout"] == pytest.approx((60 / 1.1 + 60 / 1.21) / 100)


# ----------------------------------------------------------------------------- multicritère
def _doc(evals, criteres=None, options=("a", "b", "c")):
    criteres = criteres or [
        {"id": "x", "sens": "max", "poids": 0.5, "nature": "quantitatif"},
        {"id": "y", "sens": "max", "poids": 0.5, "nature": "quantitatif"}]
    return {"options": [{"id": o, "libelle": o.upper()} for o in options], "criteres": criteres,
            "evaluations": {o: {c: {"valeur": v} for c, v in e.items()} for o, e in evals.items()}}


def test_somme_ponderee_a_la_main():
    d = _doc({"a": {"x": 10, "y": 0}, "b": {"x": 0, "y": 10}, "c": {"x": 6, "y": 6}},
             criteres=[{"id": "x", "sens": "max", "poids": 3, "nature": "quantitatif"},
                       {"id": "y", "sens": "max", "poids": 1, "nature": "quantitatif"}])
    sp = mc.somme_ponderee(lire_probleme(d))
    s = {o["id"]: o["score"] for o in sp["options"]}
    assert s == pytest.approx({"a": 0.75, "b": 0.25, "c": 0.6})
    assert [o["id"] for o in sp["options"]] == ["a", "b", "c"]  # ordre de saisie conservé
    assert {o["id"]: o["rang"] for o in sp["options"]} == {"a": 1, "b": 3, "c": 2}


def test_sens_min():
    d = _doc({"a": {"x": 1}, "b": {"x": 5}}, options=("a", "b"),
             criteres=[{"id": "x", "sens": "min", "poids": 1, "nature": "quantitatif"}])
    s = {o["id"]: o["score"] for o in mc.somme_ponderee(lire_probleme(d))["options"]}
    assert s == {"a": 1.0, "b": 0.0}


def test_bascule_de_poids_a_la_main():
    # a = (1, 0), b = (0, 1) en utilité : score(a) = w, score(b) = 1 − w → bascule à w = 0,5.
    d = _doc({"a": {"x": 10, "y": 0}, "b": {"x": 0, "y": 10}}, options=("a", "b"),
             criteres=[{"id": "x", "sens": "max", "poids": 0.7, "nature": "quantitatif"},
                       {"id": "y", "sens": "max", "poids": 0.3, "nature": "quantitatif"}])
    sens = mc.sensibilite_poids(lire_probleme(d))["criteres"][0]
    assert sens["bascules"][0]["poids"] == pytest.approx(0.5)
    assert sens["intervalle_stable"] == pytest.approx([0.5, 1.0])


def test_contrainte_eliminatoire_distincte_du_poids():
    d = _doc({"a": {"x": 10, "y": 10}, "b": {"x": 5, "y": 5}, "c": {"x": 0, "y": 0}})
    d["criteres"][1]["contrainte"] = {"operateur": ">=", "seuil": 8}
    p = lire_probleme(d)
    assert set(p.eliminations()) == {1, 2}
    sp = mc.somme_ponderee(p)
    assert {o["id"]: o["rang"] for o in sp["options"]} == {"a": 1, "b": None, "c": None}
    assert sp["options"][1]["score"] is not None  # le score reste visible


def test_qualitatif_jamais_calcule_et_ordinal_sur_accord():
    crit = [{"id": "x", "sens": "max", "poids": 0.5, "nature": "quantitatif"},
            {"id": "o", "sens": "max", "poids": 0.5, "nature": "ordinal", "echelle": ["bas", "moyen", "haut"]},
            {"id": "q", "sens": "max", "poids": 0.9, "nature": "qualitatif"}]
    d = _doc({"a": {"x": 10, "o": "bas", "q": "super"}, "b": {"x": 0, "o": "haut", "q": "bof"}},
             criteres=crit, options=("a", "b"))
    s1 = mc.somme_ponderee(lire_probleme(d))
    d2 = copy.deepcopy(d)
    d2["evaluations"]["a"]["q"]["valeur"] = "très différent"
    assert s1["options"][0]["score"] == mc.somme_ponderee(lire_probleme(d2))["options"][0]["score"]
    assert [c["id"] for c in s1["criteres"]] == ["x"]  # ordinal non converti : hors somme
    d["criteres"][1]["conversion_numerique"] = True
    s3 = mc.somme_ponderee(lire_probleme(d))
    assert [c["id"] for c in s3["criteres"]] == ["x", "o"]
    assert {o["id"]: o["score"] for o in s3["options"]} == pytest.approx({"a": 0.5, "b": 0.5})


def test_pareto_cas_construit():
    # c est dominé par a (meilleur partout) ; a et b sont incomparables ; d égale a partout (pas de dominance).
    d = _doc({"a": {"x": 8, "y": 6}, "b": {"x": 4, "y": 9}, "c": {"x": 7, "y": 5}, "d": {"x": 8, "y": 6}},
             options=("a", "b", "c", "d"))
    r = {o["id"]: o for o in mc.pareto(lire_probleme(d))["options"]}
    assert r["c"]["dominee_par"] == ["a", "d"]
    assert r["a"]["efficace"] and r["b"]["efficace"] and r["d"]["efficace"]


def test_surclassement_veto():
    # a gagne sur 3 critères sur 4 mais s'effondre sur le 4e : la discordance bloque a S b.
    crit = [{"id": k, "sens": "max", "poids": 0.25, "nature": "quantitatif"} for k in "wxyz"]
    d = _doc({"a": {"w": 10, "x": 10, "y": 10, "z": 0}, "b": {"w": 9, "x": 9, "y": 9, "z": 10}},
             criteres=crit, options=("a", "b"))
    r = mc.surclassement(lire_probleme(d), 0.7, 0.3)
    paire = next(x for x in r["paires"] if x["a"] == "a")
    assert paire["concordance"] == pytest.approx(0.75) and paire["discordance"] == pytest.approx(1.0)
    assert not paire["surclasse"]
    assert mc.somme_ponderee(lire_probleme(d))["options"][0]["rang"] == 1  # compensatoire : a passe devant


def test_redondance_et_avertissement_peu_options():
    d = _doc({"a": {"x": 1, "y": 2}, "b": {"x": 2, "y": 4}, "c": {"x": 3, "y": 6}})
    r = mc.redondance(lire_probleme(d))
    assert r["paires"] and r["paires"][0]["correlation"] == pytest.approx(1)
    assert r["avertissements"]


def test_acceptabilite_reproductible_et_coherente():
    d = json.loads((config.EXEMPLES / "parcours-temps" / "decision.json").read_text(encoding="utf-8"))
    p = lire_probleme(d)
    r1 = mc.acceptabilite(p, tirages=3000, graine=7)
    r2 = mc.acceptabilite(p, tirages=3000, graine=7)
    assert r1["options"] == r2["options"] and r1["graine"] == 7
    for o in r1["options"]:
        assert sum(o["probabilite_rangs"]) + o["probabilite_eliminee"] == pytest.approx(1)
    premier = sum(o["probabilite_premier"] for o in r1["options"])
    assert premier == pytest.approx(1)


def test_acceptabilite_dominance_stricte():
    # b domine strictement a : a n'est jamais premier, quels que soient les poids.
    d = _doc({"a": {"x": 1, "y": 1}, "b": {"x": 2, "y": 3}}, options=("a", "b"))
    r = mc.acceptabilite(lire_probleme(d), tirages=2000, graine=1, mode="libre")
    assert r["options"][0]["probabilite_premier"] == 0


def test_ce_qui_devrait_changer_verifie_par_recalcul():
    d = _doc({"a": {"x": 10, "y": 2}, "b": {"x": 4, "y": 9}, "c": {"x": 6, "y": 5}},
             criteres=[{"id": "x", "sens": "max", "poids": 0.7, "nature": "quantitatif"},
                       {"id": "y", "sens": "max", "poids": 0.3, "nature": "quantitatif"}])
    r = mc.ce_qui_devrait_changer(lire_probleme(d))
    assert r["tete"] == ["a"]
    b = next(o for o in r["options"] if o["id"] == "b")
    # Changement de poids proposé : le recalcul doit mettre b en tête (ex æquo accepté).
    sugg = b["poids"][0]
    d2 = copy.deepcopy(d)
    j = [c["id"] for c in d2["criteres"]].index(sugg["critere"])
    autre = 1 - j
    d2["criteres"][j]["poids"] = sugg["poids_necessaire"]
    d2["criteres"][autre]["poids"] = 1 - sugg["poids_necessaire"]
    s = {o["id"]: o["score"] for o in mc.somme_ponderee(lire_probleme(d2))["options"]}
    assert s["b"] >= max(s.values()) - 1e-7
    # Changement d'évaluation proposé (dans la plage) : idem.
    ev = next(e for e in b["evaluations"] if not e["hors_plage"])
    d3 = copy.deepcopy(d)
    d3["evaluations"]["b"][ev["critere"]]["valeur"] = ev["valeur_necessaire"]
    s = {o["id"]: o["score"] for o in mc.somme_ponderee(lire_probleme(d3))["options"]}
    assert s["b"] >= max(s.values()) - 1e-7


def test_domaine_borne_la_valeur_necessaire():
    # b ne peut rattraper a sur x qu'avec une probabilité > 1 : le domaine [0, 1] l'interdit.
    crit = [{"id": "x", "sens": "max", "poids": 0.1, "nature": "quantitatif", "domaine": [0, 1]},
            {"id": "y", "sens": "max", "poids": 0.9, "nature": "quantitatif"}]
    d = _doc({"a": {"x": 0.5, "y": 10}, "b": {"x": 0.4, "y": 0}}, criteres=crit, options=("a", "b"))
    b = next(o for o in mc.ce_qui_devrait_changer(lire_probleme(d))["options"] if o["id"] == "b")
    ex = next(e for e in b["evaluations"] if e["critere"] == "x")
    assert ex["valeur_necessaire"] is None and not ex["atteignable"]


def test_document_invalide():
    with pytest.raises(ErreurDecision):
        lire_probleme({"options": [{"id": "a"}], "criteres": [{"id": "x"}]})


# ----------------------------------------------------------------------------- exemple de référence et API
def test_exemple_ines_conforme():
    d = json.loads((config.EXEMPLES / "parcours-temps" / "decision.json").read_text(encoding="utf-8"))
    assert d["fictif"] is True
    assert [o["id"] for o in d["options"]] == ["concentration", "uniforme", "dynamique", "alternance", "marges"]
    natures = {c["nature"] for c in d["criteres"]}
    assert natures == {"quantitatif", "ordinal", "qualitatif"}
    assert any(c.get("contrainte") for c in d["criteres"])
    r = mc.analyse(d, tirages=1000)
    assert r["graine"] == 12345 and r["maillon_faible"]["statut"] == "intuition"


def test_api_decision(client):
    ex = client.get("/api/decision/exemples").json()
    nom = next(e["nom"] for e in ex if e["nom"] == "parcours-temps--decision")
    d = client.get(f"/api/decision/exemples/{nom}").json()
    r = client.post("/api/decision/analyse", json={"decision": d, "parametres": {"tirages": 500, "graine": 3}})
    assert r.status_code == 200 and r.json()["graine"] == 3
    assert client.post("/api/decision/analyse", json={"options": []}).status_code == 422
    assert client.post("/api/decision/ahp", json={"matrice": [[1, 3], [1 / 3, 1]]}).status_code == 200
    assert client.post("/api/decision/incertitude", json=TABLE).status_code == 200
    # Persistance par l'API générique.
    cree = client.post("/api/documents/decision", json=d).json()
    assert client.get(f"/api/documents/decision/{cree['id']}").json()["contenu"]["question"] == d["question"]


def test_api_bornes_et_erreurs_de_donnees(client):
    """Revue d'architecture : entrées démesurées ou mal typées → 422 explicite, jamais 500 ni calcul interminable."""
    import numpy as np
    grande = np.ones((30, 30)).tolist()
    r = client.post("/api/decision/ahp", json={"matrice": grande})
    assert r.status_code == 422 and "au plus" in r.json()["detail"]
    noeud = {"type": "terminal", "valeur": 1}
    for _ in range(3000):
        noeud = {"type": "decision", "enfants": [{"branche": "b", "noeud": noeud}]}
    r = client.post("/api/decision/arbre", json={"racine": noeud})
    assert r.status_code == 422 and "profond" in r.json()["detail"]
    r = client.post("/api/decision/incertitude", json={"options": ["a"], "scenarios": ["s"], "gains": [[1]], "alpha": "x"})
    assert r.status_code == 422
    doc = client.get("/api/decision/exemples/parcours-temps--decision").json()
    r = client.post("/api/decision/analyse", json={"decision": doc, "parametres": {"tirages": "beaucoup"}})
    assert r.status_code == 200
