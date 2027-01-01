"""Future Simulator : distributions, dépendances, expressions, sensibilité — références analytiques."""

import math

import numpy as np
import pytest

from decision_lab.simulation import expressions as ex
from decision_lab.simulation import futurs as fu
from decision_lab.simulation.distributions import Distribution, uniformes_correlees
from decision_lab.simulation.allocation import spearman

REFS = [  # (spec, moyenne, variance) calculées à la main
    ({"type": "normale", "moyenne": 3, "ecart_type": 2}, 3, 4),
    ({"type": "uniforme", "min": 2, "max": 8}, 5, 36 / 12),
    ({"type": "triangulaire", "min": 0, "mode": 3, "max": 6}, 3, (36 + 9 - 18) / 18),
    ({"type": "pert", "min": 0, "mode": 2, "max": 12}, (0 + 4 * 2 + 12) / 6, None),
    ({"type": "lognormale", "mediane": 10, "sigma": 0.5}, 10 * math.exp(0.125), 100 * (math.exp(0.25) - 1) * math.exp(0.25)),
    ({"type": "beta", "alpha": 2, "beta": 3}, 0.4, 6 / (25 * 6)),
    ({"type": "bernoulli", "p": 0.3}, 0.3, 0.21),
    ({"type": "discrete", "valeurs": [1, 2, 10], "probabilites": [0.5, 0.3, 0.2]}, 0.5 + 0.6 + 2, None),
]


@pytest.mark.parametrize("spec,moy,var", REFS)
def test_distributions_moments(spec, moy, var):
    d = Distribution(spec)
    assert d.moyenne() == pytest.approx(moy, rel=1e-9)
    if var is not None:
        assert d.variance() == pytest.approx(var, rel=1e-9)
    x = d.inverse(np.random.default_rng(0).random(200000))
    assert abs(x.mean() - moy) < 5 * math.sqrt(d.variance() / 200000) + 1e-12


def test_copule_correlation_de_rang():
    rho = np.array([[1, 0.6, -0.4], [0.6, 1, 0.0], [-0.4, 0.0, 1]])
    u, corrigee = uniformes_correlees(np.random.default_rng(1), 50000, rho)
    assert not corrigee
    assert spearman(u[:, 0], u[:, 1]) == pytest.approx(0.6, abs=0.02)
    assert spearman(u[:, 0], u[:, 2]) == pytest.approx(-0.4, abs=0.02)
    # matrice incohérente : corrigée et signalée
    _, c = uniformes_correlees(np.random.default_rng(1), 100, np.array([[1, .9, .9], [.9, 1, -.9], [.9, -.9, 1]]))
    assert c


def test_expressions_liste_blanche():
    env = {"a": np.array([1.0, 4.0]), "b": np.array([2.0, 2.0])}
    assert list(ex.calculer("max(a, b) * 2 - 1", env)) == [3, 7]
    assert list(ex.calculer("a if a > b else -b", env)) == [-2, 4]
    assert list(ex.calculer("1 < a <= 4 and b == 2", env)) == [0, 1]
    for mal in ["__import__('os')", "a.__class__", "open('x')", "[a]", "lambda: 1", "a[0]", "'texte'",
                "c + 1", "2 ** 1000", "f(a)", "exec('1')", "(a for a in b)"]:
        with pytest.raises(ex.ErreurExpression):
            ex.calculer(mal, env)


def modele_lineaire(rho=None):
    m = {"variables": [{"id": "x1", "distribution": {"type": "normale", "moyenne": 0, "ecart_type": 1}},
                       {"id": "x2", "distribution": {"type": "normale", "moyenne": 0, "ecart_type": 2}}],
         "calculs": [{"id": "y", "expression": "3 * x1 + x2"}], "sortie": "y",
         "reussite": {"expression": "y > 0"}}
    if rho is not None:
        m["correlations"] = [{"a": "x1", "b": "x2", "rho": rho}]
    return m


def test_sortie_lineaire_moments_et_probabilite():
    r = fu.simuler(modele_lineaire(), tirages=40000, graine=3)["resultat"]
    # Y ~ N(0, 9 + 4) : P(Y > 0) = 0,5 ; écart-type √13
    assert r["sortie"]["ecart_type"] == pytest.approx(math.sqrt(13), rel=0.02)
    assert r["reussite"]["bas"] <= 0.5 <= r["reussite"]["haut"]
    assert r["sensibilite"][0]["id"] == "x1"


def test_sobol_modele_lineaire():
    r = fu.sobol(modele_lineaire(), base=8192, graine=4)["resultat"]["indices"]
    s = {d["id"]: d for d in r}
    assert s["x1"]["premier_ordre"] == pytest.approx(9 / 13, abs=0.04)
    assert s["x2"]["total"] == pytest.approx(4 / 13, abs=0.04)


def test_probabilite_conditionnelle_evenements_independants():
    m = {"variables": [{"id": "x", "distribution": {"type": "uniforme", "min": 0, "max": 1}}],
         "evenements": [{"id": "e", "probabilite": 0.3}],
         "calculs": [{"id": "y", "expression": "x + e"}], "sortie": "y", "reussite": {"expression": "x > 0.5"}}
    r = fu.simuler(m, tirages=40000, graine=5, condition="e > 0.5")["resultat"]["conditionnelle"]
    assert r["p_condition"]["bas"] <= 0.3 <= r["p_condition"]["haut"]
    assert r["p_reussite_sachant"]["bas"] <= 0.5 <= r["p_reussite_sachant"]["haut"]  # indépendance


def test_temporel_forme_fermee():
    """État déterministe : s_{t+1} = 1,1·s_t, s_0 = 100 → s_12 = 100·1,1^12."""
    m = {"variables": [{"id": "s0", "distribution": {"type": "uniforme", "min": 99.999, "max": 100.001}}],
         "temporel": {"pas": 12, "etats": [{"id": "s", "initial": "s0", "evolution": "s * 1.1"}]},
         "sortie": "s", "reussite": {"expression": "min_s > 0"}}
    r = fu.simuler(m, tirages=200, graine=1)["resultat"]
    assert r["sortie"]["p50"] == pytest.approx(100 * 1.1**12, rel=1e-4)
    assert len(r["temporel"]["etats"]["s"]["p50"]) == 12


def test_reproductibilite_et_rare_wilson():
    import json
    from decision_lab import config
    m = json.loads((config.EXEMPLES / "futurs" / "futurs-atelier-ferrand.json").read_text(encoding="utf-8"))
    a, b = fu.simuler(m, tirages=3000, graine=9), fu.simuler(m, tirages=3000, graine=9)
    assert a["resultat"]["sortie"] == b["resultat"]["sortie"]
    lo, hi = fu.wilson(0, 1000)
    assert lo == 0 and 0 < hi < 0.005
    # L'hypothèse fragile « commandes » fait basculer la conclusion : l'interface doit pouvoir le montrer.
    rob = a["resultat"]["robustesse"]
    assert rob["hypothese_critique"]["id"] == "commandes" and not rob["conclusion_robuste"]
    assert a["maillon_faible"]["statut"] == "intuition"


def test_api_futurs(client):
    ex_ = client.get("/api/futurs/exemples").json()
    assert {e["id"] for e in ex_} >= {"futurs-atelier-ferrand", "futurs-theo-brun"}
    m = client.get("/api/futurs/exemples/futurs-theo-brun").json()
    r = client.post("/api/futurs/simuler", json={"modele": m, "tirages": 1000, "graine": 3,
                                                 "fausses": ["jours"]}).json()
    assert r["graine"] == 3 and r["resultat"]["hypotheses_fausses"][0]["id"] == "jours"
    bad = client.post("/api/futurs/simuler", json={"modele": {**m, "calculs": [{"id": "z", "expression": "__import__('os')"}]}})
    assert bad.status_code == 422
    v = client.post("/api/futurs/expression", json={"expression": "a * 2", "noms": ["a"]}).json()
    assert v["valide"] is True


def test_futurs_bornes_classes_imposees(client):
    m = client.get("/api/futurs/exemples/futurs-atelier-ferrand").json()
    m = m.get("contenu", m)
    r = client.post("/api/futurs/simuler", json={"modele": m, "tirages": 500, "graine": 1,
                                                  "bornes_classes": [-1e9, 0, 1e9]}).json()
    h = r["resultat"]["sortie"]["histogramme"]
    assert h["bornes"] == [-1e9, 0, 1e9] and sum(h["effectifs"]) == 500
    assert len(r["resultat"]["sortie"]["echantillon"]) == 500
    assert client.post("/api/futurs/simuler", json={"modele": m, "tirages": 200, "bornes_classes": [3, 1]}).status_code == 422


def test_futurs_modele_a_soi_rattache_au_dossier(client):
    """Trajet dossier → nouveau modèle (gabarit simple de l'interface) → simulation → lien dans le dossier."""
    dos = client.post("/api/dossiers", json={"question": "Apprendre Rust ou approfondir Python ?"}).json()["id"]
    gabarit = {"titre": "Apprendre Rust ou approfondir Python ?", "question": "Apprendre Rust ou approfondir Python ?", "dossier": dos,
               "variables": [{"id": "benefice", "libelle": "Gain", "distribution": {"type": "pert", "min": 0, "mode": 50, "max": 100}},
                             {"id": "cout", "libelle": "Coût", "distribution": {"type": "pert", "min": 20, "mode": 40, "max": 70}}],
               "evenements": [{"id": "imprevu", "libelle": "Imprévu", "probabilite": 0.15}], "correlations": [],
               "calculs": [{"id": "bilan", "expression": "benefice - cout - 30 * imprevu"}],
               "sortie": "bilan", "reussite": {"expression": "bilan > 0", "libelle": "Le gain dépasse le coût"}}
    doc = client.post("/api/documents/futurs", json=gabarit).json()
    assert client.post(f"/api/dossiers/{dos}/liens", json={"genre": "futurs", "id": doc["id"]}).status_code == 200
    assert client.get(f"/api/dossiers/{dos}").json()["contenu"]["liens"]["futurs"] == doc["id"]
    contenu = client.get(f"/api/documents/futurs/{doc['id']}").json()["contenu"]
    r = client.post("/api/futurs/simuler", json={"modele": contenu, "tirages": 2000, "graine": 1}).json()
    assert 0.4 < r["resultat"]["reussite"]["p"] < 0.75
