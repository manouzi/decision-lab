"""Socle : protection des données locales, sauvegarde, restauration, export, exemples."""

from __future__ import annotations

import json
import stat

import pytest

from decision_lab.stockage import Entrepot
from decision_lab.stockage.exemples import installer_exemples
from decision_lab.stockage.sauvegarde import (
    ErreurSauvegarde, exporter, importer, lister_sauvegardes, restaurer, sauvegarder, verifier_base,
)


def mode(p):
    return stat.S_IMODE(p.stat().st_mode)


# -- protection des données --------------------------------------------------

def test_droits_prives(tmp_path):
    e = Entrepot(tmp_path / "d" / "base.sqlite")
    e.ecrire("essai", {"a": 1})
    assert mode(tmp_path / "d") == 0o700
    assert mode(tmp_path / "d" / "base.sqlite") == 0o600
    s = sauvegarder(e.chemin)
    assert mode(s) == 0o600 and mode(s.parent) == 0o700


def test_identifiants_invalides_refuses(client):
    assert client.post("/api/documents/Mauvais$", json={}).status_code in (400, 404)
    assert client.put("/api/documents/essai/..%2F..%2Fetc", json={}).status_code in (400, 404)
    assert client.put("/api/documents/essai/a%20b", json={"x": 1}).status_code == 400


def test_pas_de_traversee_de_chemin(client):
    for url in ("/web/../pyproject.toml", "/web/%2e%2e/pyproject.toml", "/bibliotheque/../../dl"):
        r = client.get(url)
        assert r.status_code == 404 or "decision-lab" not in r.text


def test_hote_non_local_refuse(client):
    assert client.get("/api/systeme/sante", headers={"host": "attaquant.example"}).status_code == 400
    assert client.get("/api/systeme/sante", headers={"host": "127.0.0.1:8420"}).status_code == 200


def test_ecriture_depuis_une_autre_origine_refusee(client):
    r = client.post("/api/documents/essai", json={"a": 1}, headers={"origin": "http://site.example"})
    assert r.status_code == 403
    r = client.post("/api/documents/essai", json={"a": 1}, headers={"sec-fetch-site": "cross-site"})
    assert r.status_code == 403
    # formulaire HTML « simple » (text/plain) : refusé
    r = client.post("/api/documents/essai", content=b'{"a": 1}', headers={"content-type": "text/plain"})
    assert r.status_code == 415
    r = client.post("/api/documents/essai", json={"a": 1}, headers={"origin": "http://127.0.0.1:8420"})
    assert r.status_code == 200


def test_pas_de_cors_et_en_tetes_de_securite(client):
    r = client.get("/api/systeme/sante", headers={"origin": "http://site.example"})
    assert "access-control-allow-origin" not in r.headers
    assert r.headers["x-content-type-options"] == "nosniff"
    assert "frame-ancestors 'none'" in r.headers["content-security-policy"]
    assert "server" not in r.headers
    r = client.get("/")
    csp = r.headers["content-security-policy"]
    assert "'unsafe-inline'" not in csp.split("script-src")[1].split(";")[0]
    assert "'sha256-" in csp  # la carte d'import en ligne est autorisée par son empreinte


def test_taille_maximale(client, monkeypatch):
    gros = {"x": "a" * (9 * 1024 * 1024)}
    assert client.post("/api/documents/essai", json=gros).status_code == 413


def test_serveur_ecoute_en_local_seulement():
    from decision_lab import cli, config

    assert config.HOTE == "127.0.0.1"
    with pytest.raises(SystemExit):
        cli.main(["serve", "--host", "0.0.0.0"])  # l'option n'existe pas, à dessein


# -- stockage ------------------------------------------------------------------

def test_revision_inutile_evitee_et_recreation(tmp_path):
    e = Entrepot(tmp_path / "b.sqlite")
    d = e.ecrire("essai", {"a": 1}, id="x")
    assert e.ecrire("essai", {"a": 1}, id="x")["revision"] == d["revision"] == 1
    e.ecrire("essai", {"a": 2}, id="x")
    e.supprimer("essai", "x")
    assert e.ecrire("essai", {"a": 3}, id="x")["revision"] == 3  # pas de collision avec l'historique
    assert [h["contenu"]["a"] for h in e.historique("essai", "x")] == [1, 2]


def test_ordre_des_cles_conserve(tmp_path):
    e = Entrepot(tmp_path / "b.sqlite")
    d = e.ecrire("essai", {"z": 1, "a": 2, "m": 3})
    assert list(e.lire("essai", d["id"])["contenu"]) == ["z", "a", "m"]


def test_reprise_apres_arret_brutal(tmp_path):
    """Une écriture validée survit à une fermeture sans nettoyage (pas de close, WAL présent)."""
    chemin = tmp_path / "b.sqlite"
    e = Entrepot(chemin)
    e.ecrire("essai", {"a": 1}, id="x")
    # simulation : un second processus ouvre la base pendant que le premier n'a rien fermé
    e2 = Entrepot(chemin)
    assert e2.lire("essai", "x")["contenu"] == {"a": 1}
    assert e2.controle_integrite() == "ok"


# -- sauvegarde et restauration ---------------------------------------------

def test_sauvegarde_puis_restauration_avec_sauvegarde_prealable(tmp_path):
    e = Entrepot(tmp_path / "b.sqlite")
    e.ecrire("essai", {"v": "avant"}, id="x")
    s1 = sauvegarder(e.chemin)
    e.ecrire("essai", {"v": "apres"}, id="x")
    r = restaurer(s1, base=e.chemin)
    assert Entrepot(e.chemin).lire("essai", "x")["contenu"] == {"v": "avant"}
    # l'état remplacé a été sauvegardé, et rien n'a été supprimé
    prealable = verifier_base(tmp_path / "sauvegardes" / r["sauvegarde_prealable"].split("/")[-1])
    assert prealable["documents"] == 1
    assert len(lister_sauvegardes(tmp_path / "sauvegardes")) == 2
    c = Entrepot(r["sauvegarde_prealable"])
    assert c.lire("essai", "x")["contenu"] == {"v": "apres"}


def test_restauration_refuse_un_fichier_quelconque(tmp_path):
    f = tmp_path / "faux.sqlite"
    f.write_bytes(b"pas une base")
    with pytest.raises(ErreurSauvegarde):
        restaurer(f, base=tmp_path / "b.sqlite")
    assert not (tmp_path / "b.sqlite").exists()


def test_restauration_serveur_en_marche(tmp_path):
    """La connexion ouverte par le serveur voit la base restaurée."""
    e = Entrepot(tmp_path / "b.sqlite")
    e.ecrire("essai", {"v": 1}, id="x")
    s = sauvegarder(e.chemin)
    e.ecrire("essai", {"v": 2}, id="x")
    restaurer(s, base=e.chemin)
    assert e.lire("essai", "x")["contenu"] == {"v": 1}


# -- export / import ---------------------------------------------------------

def test_export_import_aller_retour(tmp_path):
    a = Entrepot(tmp_path / "a.sqlite")
    a.ecrire("dossier", {"question": "Faut-il… ?", "fictif": True}, id="d1")
    a.ecrire("dossier", {"question": "Faut-il… ? (v2)", "fictif": True}, id="d1")
    a.ecrire("journal", {"titre": "é", "fictif": True}, id="j1")
    export = json.loads(json.dumps(exporter(a)))  # passe par du JSON réel
    b = Entrepot(tmp_path / "b.sqlite")
    bilan = importer(b, export)
    assert bilan["ajoutes"] == 2 and bilan["historique_ajoute"] == 1
    assert b.lire("dossier", "d1") == a.lire("dossier", "d1")
    assert b.historique("dossier", "d1") == a.historique("dossier", "d1")
    assert importer(b, export)["identiques"] == 2  # idempotent


def test_import_ne_perd_rien_en_cas_de_conflit(tmp_path):
    a = Entrepot(tmp_path / "a.sqlite")
    a.ecrire("essai", {"v": "importe"}, id="x")
    b = Entrepot(tmp_path / "b.sqlite")
    b.ecrire("essai", {"v": "local"}, id="x")
    bilan = importer(b, exporter(a))
    assert bilan["conflits"] == ["essai/x"] and b.lire("essai", "x")["contenu"] == {"v": "local"}
    importer(b, exporter(a), remplacer=True)
    assert b.lire("essai", "x")["contenu"] == {"v": "importe"}
    assert b.historique("essai", "x")[-1]["contenu"] == {"v": "local"}


def test_import_refuse_un_format_inconnu(tmp_path):
    with pytest.raises(ErreurSauvegarde):
        importer(Entrepot(tmp_path / "b.sqlite"), {"documents": []})


# -- exemples fictifs --------------------------------------------------------

def _ecrire(chemin, contenu):
    chemin.parent.mkdir(parents=True, exist_ok=True)
    chemin.write_text(json.dumps(contenu), encoding="utf-8")


def test_exemples_jamais_d_ecrasement(tmp_path):
    ex = tmp_path / "exemples"
    _ecrire(ex / "parcours-temps" / "carte.json", {"titre": "v1", "fictif": True})
    _ecrire(ex / "parcours-temps" / "dossier-ines.json", {"question": "Q", "fictif": True})
    _ecrire(ex / "divers" / "carte-reelle.json", {"titre": "sans marque"})
    e = Entrepot(tmp_path / "b.sqlite")
    b = installer_exemples(e, ex)
    assert sorted(b["installes"]) == ["carte/ex-parcours-temps-carte", "dossier/ex-parcours-temps-dossier-ines"]
    assert b["refuses"][0]["fichier"].endswith("carte-reelle.json")
    # nouvelle version de l'exemple, non modifié par l'utilisateur : mise à jour
    _ecrire(ex / "parcours-temps" / "carte.json", {"titre": "v2", "fictif": True})
    assert installer_exemples(e, ex)["mis_a_jour"] == ["carte/ex-parcours-temps-carte"]
    # l'utilisateur modifie l'exemple : plus jamais écrasé
    e.ecrire("carte", {"titre": "ma version", "fictif": True}, id="ex-parcours-temps-carte")
    _ecrire(ex / "parcours-temps" / "carte.json", {"titre": "v3", "fictif": True})
    assert "carte/ex-parcours-temps-carte" in installer_exemples(e, ex)["preserves"]
    assert e.lire("carte", "ex-parcours-temps-carte")["contenu"]["titre"] == "ma version"
    # l'utilisateur supprime un exemple : il n'est pas réinstallé
    e.supprimer("dossier", "ex-parcours-temps-dossier-ines")
    installer_exemples(e, ex)
    assert e.lire("dossier", "ex-parcours-temps-dossier-ines") is None


def test_exemples_ne_touchent_pas_un_document_utilisateur(tmp_path):
    ex = tmp_path / "exemples"
    _ecrire(ex / "a" / "carte.json", {"titre": "exemple", "fictif": True})
    e = Entrepot(tmp_path / "b.sqlite")
    e.ecrire("carte", {"titre": "à moi"}, id="ex-a-carte")  # collision d'identifiant improbable mais possible
    assert installer_exemples(e, ex)["preserves"] == ["carte/ex-a-carte"]
    assert e.lire("carte", "ex-a-carte")["contenu"] == {"titre": "à moi"}


def test_exemples_du_depot_sont_tous_fictifs():
    from decision_lab import config

    if not config.EXEMPLES.exists():
        pytest.skip("pas encore d'exemples")
    e = Entrepot(":memory:")
    b = installer_exemples(e)
    assert b["refuses"] == [], b["refuses"]


def test_routes_systeme(client):
    assert client.get("/api/systeme/ia").json()["activee"] is False
    assert client.post("/api/systeme/ia/proposer", json={}).status_code == 503
    client.post("/api/documents/essai", json={"a": 1})
    assert client.get("/api/systeme/donnees").json()["documents"] == {"essai": 1}
    ex = client.get("/api/systeme/export")
    assert ex.json()["format"] == "decision-lab-export" and "attachment" in ex.headers["content-disposition"]


def test_aucune_ressource_externe(client):
    """Aucune page servie ne charge quoi que ce soit depuis Internet."""
    assert client.get("/api/docs").status_code == 404
    import re
    from decision_lab import config
    for f in list(config.WEB.rglob("*.html")) + list(config.WEB.rglob("*.css")) + list((config.WEB / "modules").rglob("*.js")):
        texte = f.read_text(encoding="utf-8", errors="ignore")
        assert not re.search(r"(src|href)=[\"']https?://|@import\s+url\(\s*[\"']?https?://|fetch\(\s*[\"']https?://", texte), f
