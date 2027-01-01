"""Critical Thinking : règles explicites, mise à jour bayésienne exacte, API et sauvegarde."""

from __future__ import annotations

import math

import pytest

from decision_lab import critique as ct
from decision_lab.critique import bayes, regles
from decision_lab.modeles import references


def ids(resultats):
    return {r["id"] for r in resultats}


@pytest.mark.parametrize("texte, attendu", [
    ("Les réunions sont toujours inutiles.", "absolu"),
    ("Le café améliore la concentration parce que la caféine stimule.", "causalite"),
    ("Tout le monde sait que c'est faux.", "consensus"),
    ("Les études montrent que ça marche.", "autorite"),
    ("Les ventes ont augmenté de 30 %.", "chiffre"),
    ("Ce traitement est très efficace.", "vague"),
    ("Le marché va s'effondrer.", "futur"),
    ("Il faut interdire les écrans.", "valeur"),
    ("Mon ami a essayé et ça a marché.", "anecdote"),
    ("Soit on licencie, soit on ferme.", "dilemme"),
])
def test_regles_de_texte(texte, attendu):
    assert attendu in ids(regles.analyser_texte(texte))


def test_pas_de_faux_positif_sur_sous_chaine():
    # « tous » ne doit pas être détecté dans « toussoter », ni « va » dans « valeur »
    r = ids(regles.analyser_texte("Il se met à toussoter ; la valeur reste stable."))
    assert "absolu" not in r and "futur" not in r


def test_lacunes_et_maillon_faible():
    examen = {"confiance_initiale": 95,
              "preuves": [{"texte": "Impression personnelle", "statut": "intuition", "sens": "pour", "force": "faible"}]}
    lac = ids(regles.analyser_examen(examen))
    assert {"refutation", "preuve-unique", "un-seul-cote", "alternatives", "confiance"} <= lac
    assert regles.maillon_faible(examen)["statut"] == "intuition"
    complet = {**examen, "conditions_refutation": ["x"], "contre_exemples": ["y"], "explications_alternatives": ["z"],
               "hypotheses_implicites": ["h"], "acteurs": [{"texte": "a"}], "informations_manquantes": ["m"],
               "preuves": examen["preuves"] + [{"texte": "Étude", "statut": "fait", "sens": "pour", "force": "forte"}]}
    lac2 = ids(regles.analyser_examen(complet))
    assert not ({"refutation", "preuve-unique", "un-seul-cote", "alternatives", "confiance"} & lac2)
    assert regles.maillon_faible(complet)["statut"] == "intuition"  # le plus fragile reste le maillon faible


def test_bayes_exemple_du_test_medical():
    # 1 % de prévalence, sensibilité 90 %, faux positifs 9 % → 0,009 / (0,009 + 0,0891)
    r = bayes.mettre_a_jour(0.01, [bayes.indice("test", p_si_vrai=0.9, p_si_faux=0.09)])
    assert math.isclose(r["aposteriori"], 0.009 / (0.009 + 0.99 * 0.09), rel_tol=1e-12)


def test_bayes_taxis_et_sequence():
    r = bayes.mettre_a_jour(0.15, [bayes.indice("témoin", rapport=0.8 / 0.2)])
    assert math.isclose(r["aposteriori"], 12 / 29, rel_tol=1e-12)
    r2 = bayes.mettre_a_jour(0.2, [bayes.indice("a", rapport=4), bayes.indice("b", rapport=0.5)])
    assert math.isclose(r2["aposteriori"], 1 / 3, rel_tol=1e-12)
    # l'ordre des indices indépendants ne change rien
    r3 = bayes.mettre_a_jour(0.2, [bayes.indice("b", rapport=0.5), bayes.indice("a", rapport=4)])
    assert math.isclose(r2["aposteriori"], r3["aposteriori"])


@pytest.mark.parametrize("apriori", [0, 1, -0.1, 1.5])
def test_bayes_refuse_les_certitudes(apriori):
    with pytest.raises(bayes.ErreurBayes):
        bayes.mettre_a_jour(apriori, [])


def test_contenus_methodes_complets():
    refs = references()
    ms = ct.methodes()
    attendues = {"premiers-principes", "socratique", "inversion", "premortem", "contradictoire", "probabiliste",
                 "contre-exemples", "hypotheses", "second-ordre", "bayesien"}
    assert {m["id"] for m in ms} == attendues
    for m in ms:
        for champ in ct.CHAMPS_METHODE:
            assert m.get(champ), (m["id"], champ)
        for cle in m.get("sources", []):
            assert cle in refs, (m["id"], cle)
    for b in ct.biais():
        assert all(c in refs for c in b.get("sources", [])), b["id"]


def test_api_analyse_bayes_et_sauvegarde(client):
    r = client.post("/api/critique/analyse", json={"affirmation": "Les études montrent que tous les jeunes lisent moins.",
                                                   "examen": {"preuves": []}})
    assert r.status_code == 200
    d = r.json()
    assert {"autorite", "absolu"} <= ids(d["resultat"]["indices_texte"])
    assert d["limites"] and "refutation" in ids(d["resultat"]["lacunes"])
    b = client.post("/api/critique/bayes", json={"apriori": 0.1, "indices": [{"libelle": "x", "rapport": 2}, {"libelle": "y", "rapport": 3}]})
    assert b.status_code == 200 and math.isclose(b.json()["resultat"]["aposteriori"], 0.4)
    assert client.post("/api/critique/bayes", json={"apriori": 1, "indices": []}).status_code == 422
    assert client.get("/api/critique/methodes/premortem").json()["objectif_html"]
    doc = client.post("/api/documents/critique", json={"affirmation": "a", "fictif": True}).json()
    assert client.get(f"/api/documents/critique/{doc['id']}").status_code == 200


def test_examen_rattache_a_un_dossier(client):
    d = client.post("/api/dossiers", json={"question": "Ouvrir une seconde boutique ?", "fictif": True}).json()
    ex = client.post("/api/documents/critique", json={"affirmation": "La clientèle suffira.", "titre": "La clientèle suffira.",
                                                      "dossier": d["id"], "fictif": True}).json()
    lent = client.get(f"/api/dossiers/{d['id']}").json()["lentilles"]["critique"]
    assert [x["id"] for x in lent] == [ex["id"]] and lent[0]["titre"] == "La clientèle suffira."


def test_se_rendre_n_est_pas_une_cause():
    assert "causalite" not in ids(regles.analyser_texte("Il se rend au bureau à vélo."))
    assert "causalite" in ids(regles.analyser_texte("Le sport rend plus heureux."))


def test_bayes_rapports_extremes_sans_nan():
    r = bayes.mettre_a_jour(0.5, [bayes.indice("a", rapport=1e200), bayes.indice("b", rapport=1e200)])
    assert r["aposteriori"] == 1.0 and math.isfinite(r["cote_aposteriori"])
    r = bayes.mettre_a_jour(0.5, [bayes.indice("a", rapport=1e-200), bayes.indice("b", rapport=1e-200)])
    assert 0 <= r["aposteriori"] < 1e-300 and not math.isnan(r["aposteriori"])


def test_bayes_indice_refutant():
    with pytest.raises(bayes.ErreurBayes, match="réfute"):
        bayes.indice("x", p_si_vrai=0, p_si_faux=0.3)
