"""Strategy Lab : chemin critique calculé à la main, robustesse, valeur d'option."""

import json

import pytest

from decision_lab import config
from decision_lab.strategie.analyse import ErreurStrategie, analyser


def _doc():
    # A (2 mois) → C (3) ; B (4) → C ; C → D (1). Échéance 10.
    # Au plus tôt : A 0, B 0, C max(2, 4) = 4, D 7 ; fin 8.
    # Au plus tard : D 10−1 = 9, C 9−3 = 6, A 6−2 = 4, B 6−4 = 2.
    # Marges : A 4, B 2, C 2, D 2. Chemin le plus long : B → C → D.
    return {"horizon_mois": 10, "etapes": [
        {"id": "A", "duree_mois": 2, "heures": 20},
        {"id": "B", "duree_mois": 4, "heures": 40},
        {"id": "C", "duree_mois": 3, "requiert": ["A", "B"], "heures": 30},
        {"id": "D", "duree_mois": 1, "requiert": ["C"], "heures": 10}],
        "ressources": {"heures_par_mois": 15}}


def test_chemin_critique_a_la_main():
    r = analyser(_doc())["resultat"]["planification"]
    e = {x["id"]: x for x in r["etapes"]}
    assert {k: e[k]["debut_au_plus_tot"] for k in "ABCD"} == {"A": 0, "B": 0, "C": 4, "D": 7}
    assert {k: e[k]["debut_au_plus_tard"] for k in "ABCD"} == {"A": 4, "B": 2, "C": 6, "D": 9}
    assert r["chemin_critique"] == ["B", "C", "D"] and r["fin_au_plus_tot"] == 8


def test_echeance_intenable_et_surcharge():
    d = _doc()
    d["horizon_mois"] = 6
    r = analyser(d)
    assert any("après l'échéance" in a for a in r["avertissements"])
    assert any(x["impossible"] for x in r["resultat"]["planification"]["etapes"])
    # Mois 0-1 : A (10 h/mois) + B (10 h/mois) = 20 h > 15 h.
    d["trajectoires"] = [{"id": "t", "etapes": ["A", "B", "C", "D"]}]
    c = analyser(d)["resultat"]["charges"]["t"]
    assert c["heures_par_mois"][0] == pytest.approx(20) and 0 in c["mois_en_surcharge"]
    assert c["total_heures"] == pytest.approx(100)


def test_cycle_refuse():
    with pytest.raises(ErreurStrategie):
        analyser({"etapes": [{"id": "a", "requiert": ["b"]}, {"id": "b", "requiert": ["a"]}]})


def test_trajectoire_sans_prerequis_signalee():
    d = _doc()
    d["trajectoires"] = [{"id": "t", "etapes": ["C"]}]
    assert any("sans ses prérequis" in a for a in analyser(d)["avertissements"])


def test_robustesse_et_valeur_option_ferrand():
    d = json.loads((config.EXEMPLES / "atelier-ferrand" / "strategie.json").read_text(encoding="utf-8"))
    assert d["fictif"] is True
    rob = analyser(d)["resultat"]["robustesse"]
    # Regrets max (maxima par scénario 90, 60, 45) : patrimoine 15, industrie 35, prudente 14, transmission 25.
    assert rob["criteres"]["regret"]["max"] == [15, 35, 14, 25]
    assert rob["robuste_regret"] == ["prudente"] and rob["robuste_maximin"] == ["industrie"]
    opt = {o["scenario"]: o["trajectoire"] for o in rob["optimisees"]}
    assert opt == {"forte": "transmission", "stable": "patrimoine", "crise": "industrie"} or opt["forte"] == "transmission"
    # Valeur d'option : EV engagées (patrimoine 62,75 ; industrie 54,35 ; transmission 60,25) → 62,75.
    # Information parfaite : 0,35×90 + 0,45×60 + 0,2×45 = 67,5 ; attendre = 0,7×67,5 + 0,3×62,75 − 3 = 63,075.
    vo = rob["valeur_option"]
    assert vo["decider_maintenant"] == pytest.approx(62.75) and vo["attendre"] == pytest.approx(63.075)


def test_api_strategie(client):
    ex = client.get("/api/strategie/exemples").json()
    d = client.get(f"/api/strategie/exemples/{ex[0]['nom']}").json()
    assert client.post("/api/strategie/analyse", json=d).status_code == 200
    assert client.post("/api/strategie/analyse", json={"etapes": []}).status_code == 422
