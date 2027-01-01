"""Analyse structurelle des cartes (System Mapper) : cas calculés à la main."""

import pytest

from decision_lab.systemes.analyse import analyser


def carte(liens, types=None):
    ids = sorted({x for l in liens for x in l[:2]})
    return {"noeuds": [{"id": i, "libelle": i.upper(), "type": (types or {}).get(i, "variable")} for i in ids],
            "liens": [{"id": f"l{k}", "source": l[0], "cible": l[1], "polarite": l[2],
                       **({"delai": l[3]} if len(l) > 3 else {}), "statut": "incertain"} for k, l in enumerate(liens)]}


def test_type_des_boucles_et_delais():
    r = analyser(carte([("a", "b", 1), ("b", "a", 1)]))["resultat"]["boucles"]
    assert [b["type"] for b in r] == ["R"]
    r = analyser(carte([("a", "b", 1, {"valeur": 2, "unite": "semaines"}),
                        ("b", "c", -1, {"valeur": 1, "unite": "mois"}), ("c", "a", 1)]))["resultat"]["boucles"]
    assert r[0]["type"] == "B" and r[0]["delai_total"] == pytest.approx(2 + 52 / 12, abs=1e-3)
    assert r[0]["delais_manquants"] == 1
    # deux liens négatifs : amplificatrice
    assert analyser(carte([("a", "b", -1), ("b", "a", -1)]))["resultat"]["boucles"][0]["type"] == "R"
    # polarité manquante : inconnue
    r = analyser(carte([("a", "b", 1), ("b", "a", None)]))
    assert r["resultat"]["boucles"][0]["type"] == "inconnue" and r["avertissements"]


def test_dependance_critique_et_goulot():
    # a → b → c(objectif) : b est critique ; ajouter a → c le rend non critique
    r = analyser(carte([("a", "b", 1), ("b", "c", 1)], {"c": "objectif"}))["resultat"]
    assert [d["noeud"] for d in r["dependances_critiques"]] == ["b"]
    # intermédiarité normalisée (orientée) de b : 1 chemin sur (n−1)(n−2) = 2 paires ordonnées → 0,5
    assert r["goulots"][0]["noeud"] == "b" and r["goulots"][0]["intermediarite"] == pytest.approx(0.5)
    r = analyser(carte([("a", "b", 1), ("b", "c", 1), ("a", "c", 1)], {"c": "objectif"}))["resultat"]
    assert r["dependances_critiques"] == []


def test_effets_indirects_polarite_composee():
    r = analyser(carte([("a", "b", -1), ("b", "c", -1)]))["resultat"]["effets_indirects"]
    e = next(x for x in r if x["source"] == "a" and x["cible"] == "c")
    assert e["polarite"] == 1 and not e["lien_direct"]
    r = analyser(carte([("a", "b", -1), ("b", "c", -1), ("a", "d", 1), ("d", "c", -1)]))["resultat"]["effets_indirects"]
    assert next(x for x in r if x["source"] == "a" and x["cible"] == "c")["polarite"] == "ambigue"


def test_carte_ines_et_api(client):
    import json
    from decision_lab import config
    c = json.loads((config.EXEMPLES / "parcours-temps" / "carte.json").read_text(encoding="utf-8"))
    r = client.post("/api/carte/analyse", json=c).json()
    types = {b["type"] for b in r["resultat"]["boucles"]}
    assert {"R", "B"} <= types
    assert all(r["resultat"]["limites_par_mecanisme"][k] for k in ("boucles", "goulots", "leviers"))
    trop = {"noeuds": [{"id": str(i)} for i in range(400)], "liens": []}
    assert client.post("/api/carte/analyse", json=trop).status_code == 422
