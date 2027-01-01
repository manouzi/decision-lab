def test_cycle_de_vie_d_un_dossier(client):
    r = client.post("/api/dossiers", json={"question": "  Faut-il changer de logement ?  ", "fictif": True})
    assert r.status_code == 201
    d = r.json()
    assert d["contenu"]["question"] == "Faut-il changer de logement ?"
    assert d["lentilles"]["carte"] == [] and d["reevaluations"] == []

    carte = client.post("/api/documents/carte", json={"titre": "Carte du logement", "fictif": True}).json()
    j = client.post("/api/documents/journal", json={
        "titre": "Bail signé", "date_reevaluation": "2000-01-01", "fictif": True}).json()
    d = client.post(f"/api/dossiers/{d['id']}/liens", json={"genre": "carte", "id": carte["id"]}).json()
    d = client.post(f"/api/dossiers/{d['id']}/liens", json={"genre": "journal", "id": j["id"]}).json()
    assert d["contenu"]["liens"]["carte"] == carte["id"]
    assert d["lentilles"]["carte"][0]["titre"] == "Carte du logement"
    # la lentille pointe désormais vers le dossier
    assert client.get(f"/api/documents/carte/{carte['id']}").json()["contenu"]["dossier"] == d["id"]
    assert d["reevaluations"][0]["en_retard"] is True

    # une lentille qui pointe vers le dossier sans y être liée apparaît aussi
    client.post("/api/documents/decision", json={"question": "Lequel ?", "dossier": d["id"]})
    d = client.get(f"/api/dossiers/{d['id']}").json()
    assert d["lentilles"]["decision"][0]["lie"] is False

    liste = client.get("/api/dossiers").json()
    assert liste[0]["lentilles"]["carte"] == 1 and liste[0]["prochaine_reevaluation"]["id"] == j["id"]

    d = client.delete(f"/api/dossiers/{d['id']}/liens/carte/{carte['id']}").json()
    assert d["contenu"]["liens"]["carte"] is None and d["lentilles"]["carte"] == []
    assert client.get(f"/api/documents/carte/{carte['id']}").json()["contenu"]["dossier"] is None

    d = client.patch(f"/api/dossiers/{d['id']}", json={"objectif": "Réduire les trajets"}).json()
    assert d["contenu"]["objectif"] == "Réduire les trajets" and d["contenu"]["liens"]["journal"] == [j["id"]]
    assert client.delete(f"/api/dossiers/{d['id']}").json()["lentilles_conservees"]
    assert client.get(f"/api/documents/carte/{carte['id']}").status_code == 200


def test_dossier_validation(client):
    assert client.post("/api/dossiers", json={"question": ""}).status_code == 422
    d = client.post("/api/dossiers", json={"question": "Q"}).json()
    assert client.post(f"/api/dossiers/{d['id']}/liens", json={"genre": "carte", "id": "absent"}).status_code == 404
    assert client.post(f"/api/dossiers/{d['id']}/liens", json={"genre": "autre", "id": "x"}).status_code == 400
    assert client.post("/api/dossiers", json={"question": "Q", "liens": {"carte": "absent"}}).status_code == 404
    assert client.get("/api/dossiers/inexistant").status_code == 404


def test_lien_manquant_signale(client, entrepot_temp):
    c = client.post("/api/documents/carte", json={"titre": "C"}).json()
    d = client.post("/api/dossiers", json={"question": "Q", "liens": {"carte": c["id"]}}).json()
    entrepot_temp.supprimer("carte", c["id"])
    d = client.get(f"/api/dossiers/{d['id']}").json()
    assert d["lentilles"]["carte"][0]["manquant"] is True


def test_route_accueil(client):
    d = client.post("/api/dossiers", json={"question": "Q"}).json()
    client.post("/api/journal", json={
        "titre": "T", "date": "2026-01-01", "decision": "D", "dossier": d["id"], "date_reevaluation": "2026-02-01",
        "previsions": [{"id": "p1", "evenement": "E", "probabilite": 0.4, "echeance": "2026-03-01"},
                       {"id": "p2", "evenement": "F", "probabilite": 0.4, "echeance": "2999-01-01"}]})
    a = client.get("/api/systeme/accueil").json()
    assert a["dossiers_recents"][0]["id"] == d["id"] and a["reevaluations"][0]["en_retard"]
    assert [p["prevision"] for p in a["previsions_a_resoudre"]] == ["p1"]
