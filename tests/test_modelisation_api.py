"""API du parcours « temps d'Inès » (Livraison 1)."""
import pytest


def test_parcours_temps_complet(client):
    d = client.get("/api/parcours/temps").json()
    assert d["situation"]["fictif"] is True and d["carte"]["fictif"] is True
    assert set(d["strategies"]) == {"concentration", "uniforme", "dynamique", "alternance", "marges"}

    r = client.post("/api/parcours/temps/simuler", json={"tirages": 100, "graine": 42,
                                                          "surcharges": {"p_imprevu": 0.5}}).json()
    assert r["graine"] == 42 and r["tirages"] == 100
    assert r["hypotheses"] and r["limites"] and r["maillon_faible"]["statut"] == "intuition"
    assert r["resultat"]["parametres"]["p_imprevu"] == 0.5
    s = r["resultat"]["strategies"]["uniforme"]
    assert len(s["series"]["energie"]["p50"]) == 52 and len(s["reference"]["heures"]) == 52

    # plafond du nombre de tirages
    r = client.post("/api/parcours/temps/simuler", json={"tirages": 10**9, "strategies": ["uniforme"]}).json()
    assert r["tirages"] <= 20000

    assert client.post("/api/parcours/temps/simuler", json={"surcharges": {"p_imprevu": 3}}).status_code == 422

    b = client.post("/api/parcours/temps/balayage", json={"param_x": "p_imprevu", "valeurs_x": [0, 0.6],
                                                          "param_y": "cout_fragmentation", "valeurs_y": [0, 0.2],
                                                          "tirages": 40}).json()
    assert len(b["resultat"]["grille"]) == 2

    e = client.post("/api/parcours/temps/evaluations", json={"tirages": 50}).json()
    assert e["resultat"]["evaluations"]["marges"]["valeur"]["statut"] == "hypothese"


def test_parcours_entrees_mal_typees_422(client):
    for corps in ({"objectif_projets": "x"}, {"surcharges": [1, 2]}, {"strategies": "concentration"}):
        assert client.post("/api/parcours/temps/simuler", json={**corps, "tirages": 50}).status_code == 422, corps
    r = client.post("/api/parcours/temps/balayage", json={"param_x": "p_imprevu", "valeurs_x": None,
                                                           "param_y": "stress", "valeurs_y": [0, 1]})
    assert r.status_code == 422


def test_parcours_situations_nommees(client):
    r = client.post("/api/parcours/temps/situations", json={"tirages": 100, "graine": 3}).json()
    assert set(r["resultat"]) == {"reference", "echeances", "apprentissage", "chargee", "differe"}
    for v in r["resultat"].values():
        assert v["en_tete"] != v["second"] and v["erreur"] >= 0
    # la composition de la valeur est exposée et s'additionne
    s = client.post("/api/parcours/temps/simuler", json={"tirages": 100, "surcharges": {"valeur_energie": 1}}).json()
    for v in s["resultat"]["strategies"].values():
        c = v["composition_valeur"]
        assert sum(c.values()) == pytest.approx(v["indicateurs"]["valeur"]["moyenne"], rel=1e-6)
        assert c["energie"] > 0 and 0 <= v["p_meilleure_erreur"] < 0.06


def test_parcours_dependance_du_classement(client):
    r = client.post("/api/parcours/temps/dependance", json={"tirages": 60, "graine": 2}).json()["resultat"]
    assert r["tete"] in {"concentration", "uniforme", "dynamique", "alternance", "marges"}
    h = r["hypotheses"]
    assert h and all(a["marge_min"] <= b["marge_min"] for a, b in zip(h, h[1:]))  # triées de la plus fragile
    assert all(not x["id"].startswith("valeur_") or x["id"] == "valeur_partielle" for x in h)  # préférences exclues
