"""Journal : exactitude de la calibration (calculs à la main), règles du diagnostic, API."""

import math

import pytest
from scipy.stats import binomtest

from decision_lab.journal.calibration import analyse, brier, courbe, decomposition_murphy, wilson
from decision_lab.journal.diagnostic import diagnostiquer

# Exemple calculé à la main :
#   f = 0,7 0,7 0,2 0,2 0,2   o = 1 0 0 0 1
#   BS = (0,09 + 0,49 + 0,04 + 0,04 + 0,64) / 5 = 1,30 / 5 = 0,26
#   ō = 2/5 = 0,4 ; classe 0,7 : n=2, ō=1/2 ; classe 0,2 : n=3, ō=1/3
#   REL = [2·(0,7−0,5)² + 3·(0,2−1/3)²] / 5 = (0,08 + 0,05333…) / 5 = 0,026666…
#   RES = [2·(0,5−0,4)² + 3·(1/3−0,4)²] / 5 = (0,02 + 0,01333…) / 5 = 0,006666…
#   UNC = 0,4 · 0,6 = 0,24      et REL − RES + UNC = 0,26 = BS
PAIRES = [(0.7, 1), (0.7, 0), (0.2, 0), (0.2, 0), (0.2, 1)]


def test_brier_a_la_main():
    assert brier(PAIRES) == pytest.approx(0.26, abs=1e-12)
    assert brier([(0.5, 0), (0.5, 1)]) == pytest.approx(0.25)
    assert brier([(1.0, 1), (0.0, 0)]) == 0


def test_decomposition_de_murphy_a_la_main():
    d = decomposition_murphy(PAIRES)
    assert d["fiabilite"] == pytest.approx(2 / 75, abs=1e-12)  # 0,0266…
    assert d["resolution"] == pytest.approx(1 / 150, abs=1e-12)  # 0,00666…
    assert d["incertitude"] == pytest.approx(0.24, abs=1e-12)
    assert d["fiabilite"] - d["resolution"] + d["incertitude"] == pytest.approx(brier(PAIRES), abs=1e-12)


def test_identite_de_murphy_sur_des_donnees_variees():
    import random

    rng = random.Random(7)
    paires = [(p := rng.choice([0.1, 0.3, 0.5, 0.8, 0.95]), int(rng.random() < p)) for _ in range(500)]
    d = decomposition_murphy(paires)
    assert d["fiabilite"] - d["resolution"] + d["incertitude"] == pytest.approx(brier(paires), abs=1e-12)


def test_prevision_parfaitement_calibree_fiabilite_nulle():
    paires = [(0.25, 1)] + [(0.25, 0)] * 3 + [(0.75, 1)] * 3 + [(0.75, 0)]
    assert decomposition_murphy(paires)["fiabilite"] == pytest.approx(0, abs=1e-15)


def test_wilson_contre_scipy_et_valeur_publiee():
    for k, n in [(7, 10), (0, 5), (5, 5), (1, 30), (13, 20)]:
        ic = binomtest(k, n).proportion_ci(confidence_level=0.95, method="wilson")
        assert wilson(k, n) == pytest.approx((ic.low, ic.high), abs=1e-9)
    bas, haut = wilson(7, 10)
    assert (round(bas, 4), round(haut, 4)) == (0.3968, 0.8922)


def test_courbe_intervalles():
    pts = courbe([(0.05, 0), (0.15, 0), (0.95, 1), (1.0, 1)])
    assert [(p["de"], p["n"]) for p in pts] == [(0.0, 1), (0.1, 1), (0.9, 2)]
    assert all(p["ic_bas"] <= p["frequence"] <= p["ic_haut"] for p in pts)


def test_courbe_masquee_sous_le_minimum():
    env = analyse(PAIRES, minimum=20)
    assert env["resultat"]["courbe"] is None and env["resultat"]["brier"] == pytest.approx(0.26)
    assert any("5 prévision" in a for a in env["avertissements"])
    assert analyse([], 20)["resultat"]["brier"] is None


# -- diagnostic ----------------------------------------------------------------

def _pistes(**r):
    return {p["categorie"] for p in diagnostiquer(r)["pistes"]}


def test_diagnostic_bonne_decision_mauvais_resultat():
    assert "bonne_decision_mauvais_resultat" in _pistes(
        resultat="contraire", meme_decision="oui", erreur_raisonnement="non", element_ignore="non")
    # sans avis sur le raisonnement, la règle ne se déclenche pas : on ne conclut pas à la place de l'utilisateur
    assert "bonne_decision_mauvais_resultat" not in _pistes(resultat="contraire", meme_decision="oui")


def test_diagnostic_mauvaise_decision_bon_resultat():
    p = _pistes(resultat="conforme", meme_decision="oui", erreur_raisonnement="non", element_ignore="oui")
    assert {"mauvaise_decision_bon_resultat", "erreur_raisonnement"} <= p


def test_diagnostic_autres_categories():
    assert _pistes(hypothese_fausse="oui", element_connaissable="non", contexte_change="oui") == {
        "hypothese_incorrecte", "information_imprevisible", "changement_contexte"}
    assert _pistes() == set()


def test_diagnostic_signale_le_biais_retrospectif():
    r = diagnostiquer({"resultat": "contraire", "meme_decision": "non", "erreur_raisonnement": "non",
                       "element_ignore": "non", "element_connaissable": "non"})
    assert any("rétrospectif" in a for a in r["alertes"])


def test_diagnostic_refuse_une_reponse_inconnue():
    with pytest.raises(ValueError):
        diagnostiquer({"resultat": "peut-etre"})


# -- API -----------------------------------------------------------------------

ENTREE = {
    "titre": "Accepter la mission longue", "date": "2026-03-01", "fictif": True,
    "situation": "Théo Brun, graphiste indépendant (personnage fictif), reçoit une proposition de mission de 9 mois.",
    "informations": ["Tarif journalier inférieur de 10 %", "Deux clients réguliers"],
    "hypotheses": [{"texte": "Les clients réguliers attendront", "statut": "hypothese"}],
    "options": [{"id": "o1", "libelle": "Accepter"}, {"id": "o2", "libelle": "Refuser"}],
    "option_choisie": "o1", "decision": "Accepter à 4 jours par semaine", "raisons": ["Revenu stable"],
    "confiance": "moyenne", "resultats_anticipes": "Revenu stable, un client perdu au plus",
    "previsions": [
        {"id": "p1", "evenement": "Mission prolongée au-delà de 9 mois", "probabilite": 0.6, "echeance": "2026-12-01"},
        {"id": "p2", "evenement": "Perte d'au moins un client régulier", "probabilite": 0.3, "echeance": "2026-12-01"},
    ],
    "risques": ["Dépendance à un seul client"], "date_reevaluation": "2026-09-01",
}


def test_parcours_journal(client):
    d = client.post("/api/dossiers", json={"question": "Q", "fictif": True}).json()
    r = client.post("/api/journal", json={**ENTREE, "dossier": d["id"]})
    assert r.status_code == 201, r.text
    e = r.json()
    assert e["etat"] == "a_reevaluer"  # date de réévaluation passée
    assert client.get("/api/journal/a-reevaluer").json()[0]["id"] == e["id"]
    dos = client.get(f"/api/dossiers/{d['id']}").json()
    assert dos["reevaluations"][0]["id"] == e["id"]
    assert dos["contenu"]["liens"]["journal"] == [e["id"]]  # rattachée dans les deux sens

    r = client.post(f"/api/journal/{e['id']}/resultat", json={
        "date": "2026-12-05", "description": "Mission prolongée ; un client est parti.",
        "issues": {"p1": True, "p2": True}})
    assert r.status_code == 200, r.text
    e = r.json()
    assert e["etat"] == "resolue"
    # (0,6−1)² = 0,16 ; (0,3−1)² = 0,49 ; moyenne 0,325
    assert e["comparaison"]["brier_entree"] == pytest.approx(0.325)
    assert client.get("/api/journal/a-reevaluer").json() == []

    r = client.put(f"/api/journal/{e['id']}/diagnostic", json={
        "reponses": {"resultat": "partiel", "meme_decision": "oui", "hypothese_fausse": "oui",
                     "erreur_raisonnement": "non", "element_ignore": "non"},
        "hypotheses_fausses": [0], "categories_retenues": ["hypothese_incorrecte"], "lecon": "Tester l'hypothèse."})
    assert r.status_code == 200, r.text
    assert {p["categorie"] for p in r.json()["pistes"]["pistes"]} == {
        "bonne_decision_mauvais_resultat", "hypothese_incorrecte"}
    # la version initiale (avant résultat) reste consultable
    h = client.get(f"/api/documents/journal/{e['id']}/historique").json()
    assert h[0]["contenu"]["resultat"] is None

    cal = client.get("/api/journal/calibration").json()
    assert cal["resultat"]["n"] == 2 and cal["resultat"]["brier"] == pytest.approx(0.325)
    assert cal["resultat"]["courbe"] is None
    assert client.get("/api/journal/calibration?inclure_fictifs=false").json()["resultat"]["n"] == 0


def test_validation_journal(client):
    assert client.post("/api/journal", json={**ENTREE, "option_choisie": "o9"}).status_code == 422
    assert client.post("/api/journal", json={**ENTREE, "date_reevaluation": "2020-01-01"}).status_code == 422
    p = [{**ENTREE["previsions"][0], "probabilite": 1.2}]
    assert client.post("/api/journal", json={**ENTREE, "previsions": p}).status_code == 422
    assert client.post("/api/journal", json={**ENTREE, "dossier": "absent"}).status_code == 404
    e = client.post("/api/journal", json=ENTREE).json()
    r = client.post(f"/api/journal/{e['id']}/resultat", json={"date": "2026-12-01", "description": "x",
                                                              "issues": {"p9": True}})
    assert r.status_code == 422
    assert client.post("/api/journal/diagnostic", json={"reponses": {"hasard": "bof"}}).status_code == 422


def test_calibration_au_dela_du_minimum(client):
    prev = [{"id": f"p{i}", "evenement": f"e{i}", "probabilite": 0.8, "issue": i % 5 != 0} for i in range(25)]
    client.post("/api/journal", json={**ENTREE, "previsions": prev, "fictif": False})
    cal = client.get("/api/journal/calibration").json()["resultat"]
    assert cal["n"] == 25 and cal["courbe"][0]["frequence"] == pytest.approx(0.8)
    assert math.isclose(cal["brier"], (20 * 0.04 + 5 * 0.64) / 25)


def test_exemples_theo_brun_valides_et_suffisants_pour_la_calibration():
    """Les exemples fictifs respectent le modèle et permettent de montrer une courbe."""
    import json

    from decision_lab import config
    from decision_lab.journal import Entree

    fichiers = sorted((config.EXEMPLES / "theo-brun").glob("journal-*.json"))
    assert fichiers
    resolues = 0
    for f in fichiers:
        e = Entree.model_validate(json.loads(f.read_text(encoding="utf-8")))
        assert e.fictif and e.dossier == "ex-theo-brun-dossier-theo"
        resolues += sum(p.issue is not None for p in e.previsions)
    assert resolues >= config.CALIBRATION_MIN
