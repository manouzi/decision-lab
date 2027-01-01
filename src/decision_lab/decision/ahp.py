"""Comparaisons par paires (méthode AHP de Saaty) : vecteur propre principal,
indice et ratio de cohérence."""

from __future__ import annotations

from typing import Any

import numpy as np

# Indices aléatoires de Saaty (1980), n = 1..10.
INDICE_ALEATOIRE = {1: 0.0, 2: 0.0, 3: 0.58, 4: 0.90, 5: 1.12, 6: 1.24, 7: 1.32, 8: 1.41, 9: 1.45, 10: 1.49}
ECHELLE = {1: "importance égale", 3: "un peu plus important", 5: "nettement plus important",
           7: "beaucoup plus important", 9: "extrêmement plus important"}


def matrice_depuis_jugements(elements: list[str], jugements: list[dict[str, Any]]) -> np.ndarray:
    """jugements : [{"a": id, "b": id, "valeur": x}] signifie « a est x fois plus important que b »."""
    n = len(elements)
    idx = {e: k for k, e in enumerate(elements)}
    M = np.ones((n, n))
    for jg in jugements:
        a, b, v = idx[jg["a"]], idx[jg["b"]], float(jg["valeur"])
        if v <= 0:
            raise ValueError("Un jugement de comparaison doit être strictement positif.")
        M[a, b], M[b, a] = v, 1.0 / v
    return M


def ahp(M: np.ndarray | list[list[float]]) -> dict[str, Any]:
    M = np.asarray(M, dtype=float)
    n = M.shape[0]
    if M.shape != (n, n) or n < 2:
        raise ValueError("La matrice de comparaison doit être carrée, de taille au moins 2.")
    if not np.allclose(M * M.T, 1.0, atol=1e-6):
        raise ValueError("La matrice doit être réciproque : a[i][j] × a[j][i] = 1.")
    valeurs, vecteurs = np.linalg.eig(M)
    k = int(np.argmax(valeurs.real))
    lam = float(valeurs[k].real)
    v = np.abs(vecteurs[:, k].real)
    poids = v / v.sum()
    ci = (lam - n) / (n - 1)
    ri = INDICE_ALEATOIRE.get(n)
    cr = ci / ri if ri else (0.0 if n <= 2 else None)
    geo = np.exp(np.log(M).mean(axis=1))
    geo = geo / geo.sum()
    # Jugement le plus incohérent : écart maximal entre a_ij et w_i / w_j.
    e = M * (poids[None, :] / poids[:, None])
    i, j = np.unravel_index(np.argmax(np.abs(np.log(e))), e.shape)
    avert = []
    if cr is not None and cr > 0.10:
        avert.append(f"Ratio de cohérence {cr:.3f} > 0,10 : les jugements se contredisent sensiblement. "
                     "Revoir d'abord la comparaison la plus incohérente.")
    return {
        "resultat": {
            "poids": poids.tolist(), "poids_moyenne_geometrique": geo.tolist(), "lambda_max": lam,
            "indice_coherence": ci, "ratio_coherence": cr, "indice_aleatoire": ri,
            "plus_incoherent": {"i": int(i), "j": int(j), "saisi": float(M[i, j]),
                                "implicite": float(poids[i] / poids[j])},
        },
        "hypotheses": [
            "Échelle de Saaty 1 à 9 : les nombres traduisent des mots (« nettement plus important » = 5) ; "
            "ce ne sont pas des mesures.",
            "Poids = vecteur propre principal de la matrice ; la moyenne géométrique des lignes est donnée pour comparaison.",
        ],
        "limites": [
            "Le seuil 0,10 du ratio de cohérence est une convention de Saaty, pas une loi.",
            "Une matrice cohérente peut refléter des jugements cohérents… et faux.",
            "Ajouter un élément peut inverser l'ordre des autres (inversion de rang connue de l'AHP).",
        ],
        "avertissements": avert,
    }
