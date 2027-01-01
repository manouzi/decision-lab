"""Expériences 4, 8, 9 : comparaison à des valeurs calculées à la main ou analytiques."""

import math

import numpy as np
import pytest

from decision_lab.decision import experiences as ex

G = {"T": 5, "R": 3, "P": 1, "S": 0}


def test_parties_a_la_main():
    rng = np.random.default_rng(0)
    # Donnant-donnant contre toujours trahir sur 10 tours : S + 9P = 9 ; l'autre : T + 9P = 14.
    assert ex.partie("donnant", "traitre", 10, G, 0.0, rng)[:2] == (9, 14)
    assert ex.partie("cooperant", "cooperant", 10, G, 0.0, rng)[:2] == (30, 30)
    # Méfiant contre donnant-donnant : D/C, C/D, D/C… alternance → 5 tours × (T+S) chacun sur 10 tours.
    assert ex.partie("mefiant", "donnant", 10, G, 0.0, rng)[:2] == (25, 25)
    # Rancunier contre au hasard : jamais de coopération après la première trahison.


def test_tournoi_reproductible_et_dilemme_valide():
    p = {"tours": 50, "repetitions": 2, "bruit": 0.05, "graine": 4}
    assert ex.tournoi(p)["resultat"] == ex.tournoi(p)["resultat"]
    with pytest.raises(ValueError):
        ex.tournoi({"gains": {"T": 1, "R": 3, "P": 1, "S": 0}})


def test_evolution_les_traitres_gagnent_contre_les_naifs():
    r = ex.tournoi({"strategies": ["cooperant", "traitre"], "tours": 20, "repetitions": 1, "generations": 100})["resultat"]
    assert r["evolution"][-1][1] > 0.99  # sans réciprocité, la trahison envahit
    r2 = ex.tournoi({"strategies": ["donnant", "traitre"], "tours": 50, "repetitions": 1, "generations": 100,
                     "parts_initiales": {"donnant": 0.5, "traitre": 0.5}})["resultat"]
    assert r2["evolution"][-1][0] > 0.99  # avec réciprocité et un avenir assez long, elle recule


def test_secretaire_theorie():
    r = ex.arret_optimal({"candidats": 20, "tirages": 20000, "graine": 1})["resultat"]
    # Valeur exacte pour n = 20 : k* = 7, P = (7/20) Σ_{i=8}^{20} 1/(i−1) ≈ 0,3842.
    th = (7 / 20) * sum(1 / (i - 1) for i in range(8, 21))
    assert r["lignes"][7]["p_meilleur_theorique"] == pytest.approx(th)
    assert max(r["lignes"], key=lambda l: l["p_meilleur_theorique"])["observes"] == 7
    assert r["lignes"][7]["p_meilleur"] == pytest.approx(th, abs=0.015)  # Monte-Carlo, ± 3 écarts-types
    assert th == pytest.approx(1 / math.e, abs=0.02)


def test_secretaire_cout_fait_arreter_plus_tot():
    sans = ex.arret_optimal({"candidats": 30, "cout_examen": 0.0, "tirages": 4000, "graine": 2})["resultat"]
    avec = ex.arret_optimal({"candidats": 30, "cout_examen": 0.02, "tirages": 4000, "graine": 2})["resultat"]
    assert avec["meilleur_k_pour_l_utilite"] <= sans["meilleur_k_pour_l_utilite"]


def test_valeur_echantillon_analytique_contre_monte_carlo():
    r = ex.valeur_echantillon({"moyenne_a_priori": 0.5, "incertitude_a_priori": 2, "bruit_observation": 3,
                               "cout_observation": 0.02, "tirages": 200000, "graine": 3})["resultat"]
    for l in r["lignes"][1:40:6]:
        assert l["valeur_information_mc"] == pytest.approx(l["valeur_information"], abs=0.02)
    vals = [l["valeur_information"] for l in r["lignes"]]
    assert all(b >= a - 1e-12 for a, b in zip(vals, vals[1:]))  # croissante
    assert vals[-1] < r["evpi"]  # plafonnée par l'information parfaite


def test_congestion_pigou():
    # Exemple de Pigou : route fixe 1, route partagée x. Équilibre : tout le monde sur la partagée
    # (durée moyenne 1) ; optimum : moitié-moitié (durée 0,75) ; prix de l'anarchie 4/3.
    r = ex.congestion({"duree_fixe": 1, "duree_base": 0, "sensibilite": 1, "exposant": 1, "jours": 200,
                       "reconsideration": 0.1, "graine": 5})["resultat"]
    assert r["part_equilibre"] == pytest.approx(1.0) and r["part_optimale"] == pytest.approx(0.5, abs=1e-3)
    assert r["prix_de_l_anarchie"] == pytest.approx(4 / 3, abs=1e-3)
    assert r["serie"][-1]["part_partagee"] > 0.9  # la dynamique individuelle converge vers l'équilibre


def test_communs_quota_durable_contre_effondrement():
    libre = ex.communs({"part_cooperants": 0.0, "effort_individuel": 0.02, "escalade": 0.08, "usagers": 10, "annees": 80})["resultat"]
    # Sans surenchère, 10 × 2 % = 20 % par an < taux de croissance 30 % : la ressource se maintient.
    sage = ex.communs({"part_cooperants": 0.0, "effort_individuel": 0.02, "escalade": 0.0, "usagers": 10, "annees": 400})["resultat"]
    assert not sage["effondrement"]
    # Modèle discret (prélèvement h = 0,2 puis croissance) : point fixe S = (1−h)S·[1 + r(1 − (1−h)S/K)]
    # → S* = K(1 + r − 1/(1−h)) / (r(1−h)) = 1000 × 0,05 / 0,24 ≈ 208,3.
    assert sage["serie"][-1]["stock"] == pytest.approx(1000 * (1 + 0.3 - 1 / 0.8) / (0.3 * 0.8), rel=0.01)
    coop = ex.communs({"part_cooperants": 1.0, "usagers": 10, "annees": 80})["resultat"]
    assert libre["effondrement"] and not coop["effondrement"]
    # Au rendement maximal durable depuis K/2 … ici depuis 0,8K, le stock reste au-dessus de K/2.
    assert coop["serie"][-1]["stock"] >= 500 - 1


def test_api_experiences(client):
    assert client.post("/api/decision/experiences/cooperation", json={"tours": 20, "repetitions": 1}).status_code == 200
    assert client.post("/api/decision/experiences/inconnue", json={}).status_code == 404
