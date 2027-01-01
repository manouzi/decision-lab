"""Mental Models : contenus complets et sourcés, API, carte des relations."""

from decision_lab import modeles


def test_trente_modeles_valides():
    tous = modeles.charger_brut()
    assert len(tous) >= 30
    assert modeles.valider(tous) == []
    assert sum(1 for m in tous.values() if m.get("vedette")) == 8


def test_api_liste_fiche_carte(client):
    d = client.get("/api/modeles").json()
    assert len(d["modeles"]) >= 30 and d["familles"] and d["parcours"]
    f = client.get("/api/modeles/raisonnement-bayesien").json()
    for champ in modeles.RUBRIQUES:
        assert f.get(champ), champ
    assert client.get("/api/modeles/inexistant").status_code == 404
    c = client.get("/api/modeles/carte").json()
    ids = {n["id"] for n in c["noeuds"]}
    assert all(l["source"] in ids and l["cible"] in ids for l in c["liens"])
