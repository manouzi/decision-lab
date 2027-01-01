def test_sante(client):
    r = client.get("/api/systeme/sante")
    assert r.status_code == 200 and r.json()["etat"] == "ok"


def test_documents_historique(client):
    d = client.post("/api/documents/essai", json={"a": 1}).json()
    client.put(f"/api/documents/essai/{d['id']}", json={"a": 2})
    assert client.get(f"/api/documents/essai/{d['id']}").json()["contenu"] == {"a": 2}
    h = client.get(f"/api/documents/essai/{d['id']}/historique").json()
    assert [x["contenu"] for x in h] == [{"a": 1}]
    assert client.delete(f"/api/documents/essai/{d['id']}").json() == {"supprime": True}
    assert client.get(f"/api/documents/essai/{d['id']}").status_code == 404
    assert len(client.get(f"/api/documents/essai/{d['id']}/historique").json()) == 2


def test_modules_declares(client):
    ids = [m["id"] for m in client.get("/api/systeme/modules").json()]
    assert "accueil" in ids
