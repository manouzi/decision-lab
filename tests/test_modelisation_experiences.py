"""Simulation Playground : chaque expérience comparée à une référence indépendante."""

import math

import networkx as nx
import numpy as np
import pytest

from decision_lab.simulation import experiences as xp
from decision_lab.simulation.experiences import files_attente as fa
from decision_lab.simulation.experiences import robustesse as rb
from decision_lab.simulation.experiences import propagation_reseau as pr
from decision_lab.simulation.experiences import effets_seuil as es


def test_mm1_simulation_contre_formule():
    # M/M/1, ρ = 0,5, service 1 : Wq = ρ/(μ−λ) = 1
    _, w = fa.simuler_file(0.5, 1.0, 1, 200000, "exponentielle", np.random.default_rng(1))
    assert np.mean(w[20000:]) == pytest.approx(1.0, rel=0.05)
    assert fa.erlang_c_attente(0.5, 1.0, 1) == pytest.approx(1.0)
    # M/M/2, a = 1 (λ=1, μ=1) : P(attente) = 1/3, Wq = (1/3)/(2−1) = 1/3
    assert fa.erlang_c_attente(1.0, 1.0, 2) == pytest.approx(1 / 3)
    # M/D/1 (services constants) : Wq = ρ/(2μ(1−ρ)) = 0,5 à ρ = 0,5 (formule de Pollaczek-Khintchine)
    _, w = fa.simuler_file(0.5, 1.0, 1, 200000, "constante", np.random.default_rng(2))
    assert np.mean(w[20000:]) == pytest.approx(0.5, rel=0.05)


def test_croissance_forme_fermee():
    r = xp.executer("croissance-exponentielle", {"croissance": 100, "jour_plein": 30}, 1, comparer=False)["resultat"]
    assert r["reponse"] == pytest.approx(29.0)
    r = xp.executer("croissance-exponentielle", {"croissance": 10, "jour_plein": 30}, 1, comparer=False)["resultat"]
    assert r["chiffres"][0]["valeur"] == pytest.approx(math.log(2) / math.log(1.1), abs=0.01)


def test_vendeur_de_journaux_analytique():
    mu, s, prix, cout, Q = 100, 25, 50, 30, 95
    D = np.maximum(0, mu + s * np.random.default_rng(3).standard_normal(400000))
    mc = np.mean(prix * np.minimum(D, Q) - cout * Q)
    assert mc == pytest.approx(rb.profit_espere(Q, mu, s, prix, cout), rel=0.005)


def test_cascade_sans_transmission_et_seuils_nuls():
    G = nx.path_graph(10)
    t = pr.cascades(G, 0.0, 2, 50, np.random.default_rng(1))
    assert np.allclose(t, 0.2)
    assert np.allclose(pr.cascades(G, 1.0, 1, 5, np.random.default_rng(1)), 1.0)
    fin, _ = es.adoption(np.zeros((3, 50)))
    assert np.allclose(fin, 1.0)
    # seuils réguliers 0, 1/n, 2/n… : cascade complète ; en retirant le 2e, elle s'arrête au premier
    n = 20
    s = np.arange(n)[None, :] / n
    assert es.adoption(s)[0][0] == 1.0
    s2 = s.copy(); s2[0, 1] = 0.9
    assert es.adoption(s2)[0][0] == pytest.approx(1 / n)


def test_dispersion_calcul_a_la_main():
    r = xp.executer("dispersion-projets", {"projets": 4, "effort": 40, "heures": 10, "en_parallele": 1,
                                           "incertitude": 0, "cout_changement": 0}, 1, comparer=False)["resultat"]
    assert [c["valeur"] for c in r["chiffres"][:3]] == [4.0, 10.0, 16.0]  # livraisons en 4, 8, 12, 16


def test_registre_et_api(client):
    ids = [e["id"] for e in client.get("/api/experiences").json()]
    assert {"apprentissage-oubli", "dispersion-projets", "croissance-exponentielle", "files-attente",
            "propagation-reseau", "effets-seuil", "robustesse"} <= set(ids)
    for i in ids:
        f = client.get(f"/api/experiences/{i}").json()
        for cle in ("probleme", "prediction", "parametres", "mecanismes", "limites", "application"):
            assert f.get(cle), (i, cle)
    r = client.post("/api/experiences/files-attente/simuler", json={"parametres": {"clients": 2000}, "graine": 4}).json()
    assert r["graine"] == 4 and len(r["resultat"]["comparaison"]) == 4
    assert client.post("/api/experiences/files-attente/simuler", json={"parametres": {"occupation": 2}}).status_code == 422
    assert client.post("/api/experiences/inconnue/simuler", json={}).status_code == 404


def test_dispersion_sans_cout_conserve_le_travail():
    # Sans coût de changement, l'ordre ne change pas le total de travail : dernière livraison identique.
    base = {"incertitude": 0.4, "cout_changement": 0}
    un = xp.executer("dispersion-projets", {**base, "en_parallele": 1}, 5, comparer=False)["resultat"]["chiffres"]
    tous = xp.executer("dispersion-projets", {**base, "en_parallele": 10}, 5, comparer=False)["resultat"]["chiffres"]
    assert un[2]["valeur"] == pytest.approx(tous[2]["valeur"], abs=0.11)
    assert un[0]["valeur"] < tous[0]["valeur"]
