"""Exercices de calibration : banque vérifiée, correction côté serveur, scores séparés."""

import calendar
import datetime as dt
import math
from itertools import combinations

import pytest

from decision_lab.journal import exercices as ex


def _premiers(a: int, b: int) -> int:
    return sum(1 for k in range(max(a, 2), b + 1) if all(k % d for d in range(2, math.isqrt(k) + 1)))


def _anniv_distincts(n: int) -> float:
    return math.prod((365 - i) / 365 for i in range(n))


# Chaque question « calcul » est refaite ici : aucune valeur n'est recopiée sans vérification.
CALCULS = {
    "premiers-100": lambda: _premiers(1, 99),
    "deux-puissance-20": lambda: 2**20,
    "secondes-annee": lambda: 365 * 24 * 3600,
    "factorielle-10": lambda: math.factorial(10),
    "grilles-6-49": lambda: math.comb(49, 6),
    "somme-1000": lambda: sum(range(1, 1001)),
    "diagonales-20": lambda: sum(1 for a, b in combinations(range(20), 2) if (b - a) % 20 not in (1, 19)),
    "mains-poker": lambda: math.comb(52, 5),
    "chiffres-2-100": lambda: len(str(2**100)),
    "angles-hexagone": lambda: (6 - 2) * 180,
    "feuille-pliee": lambda: 0.1e-6 * 2**42,
    "million-secondes": lambda: 1e6 / 86400,
    "interets-composes": lambda: 1000 * 1.05**30,
    "jours-2000-2100": lambda: (dt.date(2100, 1, 1) - dt.date(2000, 1, 1)).days,
    "annee-gregorienne": lambda: (dt.date(2400, 1, 1) - dt.date(2000, 1, 1)).days / 400,
    "annee-lumiere": lambda: 299_792.458 * 365.25 * 86400 / 1e12,
    "anniversaires-23": lambda: 1 - _anniv_distincts(23) > 0.5,
    "anniversaires-30": lambda: _anniv_distincts(30) > 0.5,
    "de-mere-un-six": lambda: 1 - (5 / 6) ** 4 > 0.5,
    "de-mere-double-six": lambda: 1 - (35 / 36) ** 24 > 0.5,
    "cinq-piles": lambda: math.comb(10, 5) / 2**10 > 0.3,
    "test-medical": lambda: 0.99 * 0.01 / (0.99 * 0.01 + 0.01 * 0.99) > 0.9,
    "doublement-7": lambda: math.log(2) / math.log(1.07) < 11,
    "e-pi": lambda: math.e**math.pi > math.pi**math.e,
    "racine-2": lambda: math.sqrt(2) > 1.415,
    "milliard-secondes": lambda: 1e9 / (365.25 * 86400) > 30,
    "premiers-deux-centaines": lambda: _premiers(1, 100) > _premiers(101, 200),
    "bissextile-2000": lambda: calendar.isleap(2000),
    "bissextile-1900": lambda: calendar.isleap(1900),
    "julien-moyenne": lambda: (3 * 365 + 366) / 4 == 365.25,
}

# Définitions exactes (SI 2019, UAI 2012) recalculées à partir des valeurs fixées.
DEFINITIONS = {
    "vitesse-lumiere": 299_792_458 / 1000,
    "cesium": 9_192_631_770 / 1e9,
    "unite-astronomique": 149_597_870_700 / 1e9,
    "zero-celsius": 273.15,
    "unites-base": len(["s", "m", "kg", "A", "K", "mol", "cd"]),
}


def _attendu(q):
    return q["reponse"] if q["type"] == "binaire" else q["valeur"]


def test_banque_bien_formee():
    b = ex.banque()
    assert len(b) >= 40
    for q in b.values():
        assert q["type"] in ("binaire", "intervalle")
        assert q["enonce"].strip() and q["explication"].strip()
        assert q["source"]["type"] in ("calcul", "document") and q["source"]["texte"].strip()
        if q["type"] == "binaire":
            assert isinstance(q["reponse"], bool)
        else:
            assert isinstance(q["valeur"], (int, float)) and "unite" in q
    binaires = [q for q in b.values() if q["type"] == "binaire"]
    assert 0.3 < sum(q["reponse"] for q in binaires) / len(binaires) < 0.8, "trop de « vrai » : répondre vrai suffirait"


@pytest.mark.parametrize("qid", sorted(CALCULS))
def test_calculs_refaits(qid):
    q = ex.banque()[qid]
    calcul = CALCULS[qid]()
    if q["type"] == "binaire":
        assert calcul is q["reponse"]
    else:
        assert math.isclose(calcul, q["valeur"], rel_tol=1e-4), (calcul, q["valeur"])


def test_toute_question_calcul_est_verifiee_et_les_autres_ont_une_source_documentaire():
    for q in ex.banque().values():
        if q["source"]["type"] == "calcul":
            assert q["id"] in CALCULS, f"{q['id']} : calcul non vérifié par les tests"
        else:
            assert len(q["source"]["texte"]) > 30
    for qid, v in DEFINITIONS.items():
        assert math.isclose(ex.banque()[qid]["valeur"], v, rel_tol=1e-9)


def _repondre_tout_juste(q, confiance=0.9):
    vrai = ex.banque()[q["id"]]
    if vrai["type"] == "binaire":
        return {"question": q["id"], "choix": vrai["reponse"], "confiance": confiance}
    return {"question": q["id"], "bas": vrai["valeur"] * 0.9 - 1, "haut": vrai["valeur"] * 1.1 + 1}


def test_parcours_api_et_separation_des_scores(client):
    r = client.get("/api/journal/exercices/questions?n=8&graine=3")
    assert r.status_code == 200
    qs = r.json()["questions"]
    assert len(qs) == 8 and all("valeur" not in q and "reponse" not in q and "explication" not in q for q in qs)
    assert client.get("/api/journal/exercices/questions?n=8&graine=3").json()["questions"] == qs  # graine reproductible

    corps = {"reponses": [_repondre_tout_juste(q) for q in qs]}
    corps["reponses"][0] = ({"question": qs[0]["id"], "choix": not ex.banque()[qs[0]["id"]]["reponse"], "confiance": 1.0}
                            if qs[0]["type"] == "binaire" else {"question": qs[0]["id"], "bas": -2.0, "haut": -1.0})
    r = client.post("/api/journal/exercices", json=corps)
    assert r.status_code == 201, r.text
    d = r.json()
    assert [c["juste"] for c in d["corrections"]] == [False] + [True] * 7
    assert all(c["source"]["texte"] and c["explication"] for c in d["corrections"])
    assert d["resume"]["justes"] == 7

    # Les questions vues passent après les nouvelles.
    nouvelles = client.get("/api/journal/exercices/questions?n=5").json()
    assert not any(q["deja_vue"] for q in nouvelles["questions"])
    assert nouvelles["nouvelles_restantes"] == len(ex.banque()) - 8

    bilan = client.get("/api/journal/exercices/bilan").json()
    assert set(bilan) >= {"resultat", "hypotheses", "limites", "avertissements"}
    assert bilan["resultat"]["questions_vues"] == 8 and len(bilan["resultat"]["series"]) == 1
    # Aucune fuite vers la calibration des décisions réelles.
    assert client.get("/api/journal/calibration").json()["resultat"]["n"] == 0
    assert client.get("/api/journal").json() == []


@pytest.mark.parametrize("reponse", [
    {"question": "inconnue", "choix": True, "confiance": 0.8},
    {"question": "pluton", "choix": True, "confiance": 0.3},
    {"question": "pluton", "choix": True},
    {"question": "pluton", "bas": 1, "haut": 2},
    {"question": "loi-1905", "bas": 1910, "haut": 1900},
    {"question": "loi-1905", "bas": 1900},
    {"question": "pluton", "choix": True, "confiance": 0.8, "juste": True},
])
def test_validation(client, reponse):
    assert client.post("/api/journal/exercices", json={"reponses": [reponse]}).status_code == 422


def test_plafonds_et_doublons(client):
    r = {"question": "pluton", "choix": True, "confiance": 0.8}
    assert client.post("/api/journal/exercices", json={"reponses": [r, r]}).status_code == 422
    assert client.post("/api/journal/exercices", json={"reponses": []}).status_code == 422
    assert client.get("/api/journal/exercices/questions?n=500").status_code == 422
    assert client.get("/api/journal/exercices/questions?type=autre").status_code == 422


def _serie_intervalles(client, juste: bool, n: int):
    its = [q for q in ex.banque().values() if q["type"] == "intervalle"][:n]
    reps = [{"question": q["id"], "bas": q["valeur"] - 1, "haut": q["valeur"] + 1} if juste
            else {"question": q["id"], "bas": q["valeur"] + 1, "haut": q["valeur"] + 2} for q in its]
    assert client.post("/api/journal/exercices", json={"reponses": reps}).status_code == 201


def test_verdict_intervalles(client):
    for _ in range(2):
        _serie_intervalles(client, juste=False, n=12)
    i = client.get("/api/journal/exercices/bilan").json()["resultat"]["intervalles"]
    assert i["n"] == 24 and i["contenant_la_valeur"] == 0 and i["verdict"] == "trop_etroits"


def test_verdict_attendu_en_dessous_du_minimum(client):
    _serie_intervalles(client, juste=True, n=5)
    b = client.get("/api/journal/exercices/bilan").json()
    assert b["resultat"]["intervalles"]["verdict"] is None
    assert any("Intervalles" in a for a in b["avertissements"])


def test_effacement_confirme_seulement(client):
    _serie_intervalles(client, juste=True, n=3)
    assert client.delete("/api/journal/exercices").status_code == 400
    assert client.delete("/api/journal/exercices?confirmer=true").json() == {"effacees": 1}
    assert client.get("/api/journal/exercices/bilan").json()["resultat"]["n"] == 0


def test_sources_documentaires_citees_dans_la_bibliographie():
    """Chaque question à source documentaire renvoie à une clé réelle de references.yaml."""
    import yaml

    from decision_lab import config

    refs = yaml.safe_load((config.DOCS / "bibliotheque" / "references.yaml").read_text(encoding="utf-8"))
    for q in ex.banque().values():
        if q["source"]["type"] == "document":
            assert q["source"]["cle"] in refs, f"{q['id']} : clé {q['source']['cle']!r} absente de references.yaml"
