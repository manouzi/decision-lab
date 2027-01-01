"""Moteur d'allocation du temps (Livraison 1) : comparaisons à des références indépendantes."""

import math

import numpy as np
import pytest

from decision_lab.simulation import allocation as a

CALME = {"p_imprevu": 0.0, "alea_energie": 0.0, "alea_apprentissage": 0.0, "incertitude_facteur": 0.0,
         "fatigue": 0.0, "lassitude": 0.0, "stress": 0.0, "energie_initiale": 1.0}


def test_courbes_apprentissage_formes_fermees():
    L0, k, x = np.array([0.2]), np.array([0.01]), np.array([50.0])
    # rendements décroissants : 1 − (1 − L0)·e^{−kx}
    assert a.apprendre(L0, k, x, "decroissant")[0] == pytest.approx(1 - 0.8 * math.exp(-0.5))
    # courbe en S : logit L = logit L0 + 4kx
    attendu = 1 / (1 + math.exp(-(math.log(0.2 / 0.8) + 4 * 0.01 * 50)))
    assert a.apprendre(L0, k, x, "s")[0] == pytest.approx(attendu)
    # pente initiale identique en L≈0 (décroissant) et en L=0,5 (S) : k
    h = 1e-4
    assert (a.apprendre(np.array([1e-9]), k, np.array([h]), "decroissant")[0] - 1e-9) / h == pytest.approx(0.01, rel=1e-3)
    assert (a.apprendre(np.array([0.5]), k, np.array([h]), "s")[0] - 0.5) / h == pytest.approx(0.01, rel=1e-3)


def test_oubli_demi_vie():
    L = np.array([[0.9]])
    pl, dv = np.array([0.1]), np.array([10.0])
    for _ in range(10):
        L = a.oublier(L, np.array([[0.0]]), np.array([1.0]), dv, pl)
    assert L[0, 0] - 0.1 == pytest.approx(0.4, rel=1e-9)  # l'écart au plancher a été divisé par 2
    # pratique d'entretien suffisante : aucun oubli
    assert a.oublier(np.array([[0.9]]), np.array([[1.0]]), np.array([1.0]), dv, pl)[0, 0] == pytest.approx(0.9)


def test_projet_seul_calcul_a_la_main():
    """100 h d'effort, 10 h/semaine, énergie 1 constante, pas de compétence requise → livré semaine 10."""
    sit = {"projets": [{"id": "p", "libelle": "P", "effort": 100, "valeur": 50, "incertitude": 0}],
           "competences": [], "parametres": {**CALME, "recuperation": 1.0}}
    r = a.comparer(sit, strategies=["concentration"], tirages=10, graine=1)["resultat"]["strategies"]["concentration"]
    assert r["reference"]["livraisons"]["p"] == 10
    assert r["indicateurs"]["valeur"]["moyenne"] == pytest.approx(50.0)  # V·(0,5 + 0,5·1)
    assert r["bilan_heures"]["productives"] == pytest.approx(100.0)
    assert r["bilan_heures"]["repos"] == pytest.approx(420.0)  # plus rien à faire après la livraison


def test_imprevus_esperance_analytique():
    """Heures d'imprévus par semaine : p·E[min(Exp(μ), H)] = p·μ·(1 − e^{−H/μ})."""
    sit = a.situation_defaut()
    p, mu, H, T = 0.25, 4.0, 10.0, 52
    r = a.comparer(sit, strategies=["uniforme"], tirages=4000, graine=11, series=False)
    b = r["resultat"]["strategies"]["uniforme"]["bilan_heures"]["imprevus"]
    attendu = T * p * mu * (1 - math.exp(-H / mu))
    # écart-type d'une année ≈ sqrt(T·Var(semaine)) ; tolérance 4 erreurs types
    var_semaine = p * (2 * mu**2) - (p * mu) ** 2  # majorant (sans troncature)
    assert abs(b - attendu) < 4 * math.sqrt(T * var_semaine / 4000)


def test_reproductibilite_et_graine():
    sit = a.situation_defaut()
    r1 = a.comparer(sit, tirages=200, graine=5, series=False)
    r2 = a.comparer(sit, tirages=200, graine=5, series=False)
    r3 = a.comparer(sit, tirages=200, graine=6, series=False)
    v = lambda r: r["resultat"]["strategies"]["dynamique"]["indicateurs"]["valeur"]["moyenne"]
    assert v(r1) == v(r2) and v(r1) != v(r3)
    assert r1["graine"] == 5 and r1["tirages"] == 200


def test_convergence_monte_carlo():
    """Deux lots indépendants : moyennes compatibles à 4 erreurs types près."""
    sit = a.situation_defaut()
    m = [a.comparer(sit, strategies=["concentration"], tirages=1500, graine=g, series=False)
         ["resultat"]["strategies"]["concentration"]["indicateurs"]["valeur"] for g in (1, 2)]
    assert abs(m[0]["moyenne"] - m[1]["moyenne"]) < 4 * math.hypot(m[0]["erreur_moyenne"], m[1]["erreur_moyenne"])


def test_regret_coherent():
    r = a.comparer(a.situation_defaut(), tirages=300, graine=3, series=False)["resultat"]["strategies"]
    for s in r.values():
        assert s["indicateurs"]["regret"]["min"] >= -1e-9
    assert sum(s["p_meilleure"] for s in r.values()) == pytest.approx(1.0)


def test_marge_sans_imprevu_ne_peut_que_couter():
    """Sans imprévus ni fatigue, garder une réserve retire du temps : jamais mieux que la concentration."""
    r = a.comparer(a.situation_defaut(), surcharges={**CALME}, tirages=50, graine=1,
                   strategies=["concentration", "marges"], series=False)["resultat"]["strategies"]
    assert r["marges"]["indicateurs"]["valeur"]["moyenne"] <= r["concentration"]["indicateurs"]["valeur"]["moyenne"]


def test_fragmentation_ne_touche_pas_une_activite_unique():
    sit = a.situation_defaut()
    v = [a.comparer(sit, surcharges={"cout_fragmentation": c}, tirages=100, graine=2,
                    strategies=["concentration", "uniforme"], series=False)["resultat"]["strategies"] for c in (0, 0.2)]
    assert v[0]["concentration"]["indicateurs"]["valeur"]["moyenne"] == pytest.approx(
        v[1]["concentration"]["indicateurs"]["valeur"]["moyenne"])
    assert v[1]["uniforme"]["indicateurs"]["valeur"]["moyenne"] < v[0]["uniforme"]["indicateurs"]["valeur"]["moyenne"]


@pytest.mark.parametrize("attendue", list(a.STRATEGIES))
def test_chaque_strategie_gagne_dans_sa_situation(attendue):
    """Aucune stratégie n'est favorisée par construction : chacune gagne dans une situation qui lui convient."""
    cas = a.cas_limites()[attendue]
    r = a.comparer(cas["situation"], tirages=200, graine=7, series=False)["resultat"]["strategies"]
    moy = {s: r[s]["indicateurs"]["valeur"]["moyenne"] for s in r}
    gagnante = max(moy, key=moy.get)
    assert gagnante == attendue, moy
    assert all(moy[attendue] > v for s, v in moy.items() if s != attendue), moy


def test_balayage_budget_et_forme():
    r = a.balayer(a.situation_defaut(), "p_imprevu", [0, 0.5], "cout_fragmentation", [0, 0.1, 0.2],
                  tirages=10000, budget=3000)
    g = r["resultat"]["grille"]
    assert len(g) == 3 and len(g[0]) == 2
    assert r["tirages"] == 3000 // (6 * 5)
    assert g[0][0]["gagnante"] in a.STRATEGIES


def test_validation_parametres():
    with pytest.raises(a.ErreurModele):
        a.construire(a.situation_defaut(), {"p_imprevu": 2})
    with pytest.raises(a.ErreurModele):
        a.construire(a.situation_defaut(), {"inconnu": 1})
