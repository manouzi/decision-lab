"""Distributions du contrat §6, échantillonnées par inversion de la fonction de répartition.

L'inversion (X = F⁻¹(U)) permet d'imposer des dépendances par copule gaussienne :
on tire des normales corrélées Z, on pose U = Φ(Z), puis X = F⁻¹(U).
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np
from scipy import stats

TYPES = {
    "normale": {"parametres": ["moyenne", "ecart_type"], "libelle": "Normale"},
    "lognormale": {"parametres": ["mediane", "sigma"], "libelle": "Lognormale (médiane, dispersion σ du logarithme)"},
    "triangulaire": {"parametres": ["min", "mode", "max"], "libelle": "Triangulaire"},
    "pert": {"parametres": ["min", "mode", "max"], "libelle": "PERT (bêta de forme λ = 4)"},
    "uniforme": {"parametres": ["min", "max"], "libelle": "Uniforme"},
    "beta": {"parametres": ["alpha", "beta"], "libelle": "Bêta (sur [min, max], par défaut [0, 1])"},
    "bernoulli": {"parametres": ["p"], "libelle": "Bernoulli (événement de probabilité p)"},
    "discrete": {"parametres": ["valeurs", "probabilites"], "libelle": "Discrète"},
}


class ErreurDistribution(ValueError):
    pass


def _f(d: dict[str, Any], k: str, defaut: float | None = None) -> float:
    if k not in d:
        if defaut is None:
            raise ErreurDistribution(f"paramètre manquant : {k}")
        return defaut
    try:
        v = float(d[k])
    except (TypeError, ValueError) as e:
        raise ErreurDistribution(f"{k} : nombre attendu") from e
    if not math.isfinite(v):
        raise ErreurDistribution(f"{k} : valeur non finie")
    return v


class Distribution:
    def __init__(self, spec: dict[str, Any]):
        if not isinstance(spec, dict) or spec.get("type") not in TYPES:
            raise ErreurDistribution(f"type de distribution inconnu : {spec.get('type') if isinstance(spec, dict) else spec}")
        self.spec = spec
        self.type = t = spec["type"]
        self._discret = None
        if t == "normale":
            s = _f(spec, "ecart_type")
            if s < 0:
                raise ErreurDistribution("écart-type négatif")
            self.loi = stats.norm(_f(spec, "moyenne"), max(s, 1e-12))
        elif t == "lognormale":
            m, s = _f(spec, "mediane"), _f(spec, "sigma")
            if m <= 0 or s < 0:
                raise ErreurDistribution("lognormale : médiane > 0 et σ ≥ 0")
            self.loi = stats.lognorm(s=max(s, 1e-12), scale=m)
        elif t in ("triangulaire", "pert"):
            a, c, b = _f(spec, "min"), _f(spec, "mode"), _f(spec, "max")
            if not a <= c <= b or a == b:
                raise ErreurDistribution(f"{t} : il faut min ≤ mode ≤ max et min < max")
            if t == "triangulaire":
                self.loi = stats.triang((c - a) / (b - a), loc=a, scale=b - a)
            else:
                lam = _f(spec, "lambda", 4.0)
                self.loi = stats.beta(1 + lam * (c - a) / (b - a), 1 + lam * (b - c) / (b - a), loc=a, scale=b - a)
        elif t == "uniforme":
            a, b = _f(spec, "min"), _f(spec, "max")
            if b <= a:
                raise ErreurDistribution("uniforme : min < max")
            self.loi = stats.uniform(a, b - a)
        elif t == "beta":
            al, be = _f(spec, "alpha"), _f(spec, "beta")
            a, b = _f(spec, "min", 0.0), _f(spec, "max", 1.0)
            if al <= 0 or be <= 0 or b <= a:
                raise ErreurDistribution("bêta : alpha, beta > 0 et min < max")
            self.loi = stats.beta(al, be, loc=a, scale=b - a)
        elif t == "bernoulli":
            p = _f(spec, "p")
            if not 0 <= p <= 1:
                raise ErreurDistribution("bernoulli : 0 ≤ p ≤ 1")
            self.p = p
            self.loi = None
        elif t == "discrete":
            v = spec.get("valeurs") or []
            p = spec.get("probabilites") or []
            if not v or len(v) != len(p) or len(v) > 100:
                raise ErreurDistribution("discrète : autant de valeurs que de probabilités (1 à 100)")
            v, p = np.asarray(v, float), np.asarray(p, float)
            if np.any(p < 0) or p.sum() <= 0:
                raise ErreurDistribution("discrète : probabilités positives")
            ordre = np.argsort(v)
            self._discret = (v[ordre], np.cumsum(p[ordre] / p.sum()))
            self.loi = None

    def inverse(self, u: np.ndarray) -> np.ndarray:
        """F⁻¹(u), u dans ]0, 1[."""
        if self.type == "bernoulli":
            return (u > 1 - self.p).astype(float)
        if self._discret is not None:
            v, c = self._discret
            return v[np.minimum(np.searchsorted(c, u, side="right"), len(v) - 1)]
        return self.loi.ppf(u)

    def moyenne(self) -> float:
        if self.type == "bernoulli":
            return self.p
        if self._discret is not None:
            v, c = self._discret
            return float(np.sum(v * np.diff(np.concatenate([[0], c]))))
        return float(self.loi.mean())

    def variance(self) -> float:
        if self.type == "bernoulli":
            return self.p * (1 - self.p)
        if self._discret is not None:
            v, c = self._discret
            p = np.diff(np.concatenate([[0], c]))
            m = np.sum(v * p)
            return float(np.sum(p * (v - m) ** 2))
        return float(self.loi.var())

    def quantile(self, q: float) -> float:
        return float(self.inverse(np.array([q]))[0])


def spearman_vers_pearson(rho_s: np.ndarray) -> np.ndarray:
    """Corrélation de la copule gaussienne donnant la corrélation de rang visée : ρ = 2·sin(π·ρs/6)."""
    return 2 * np.sin(np.pi * rho_s / 6)


def matrice_valide(m: np.ndarray) -> tuple[np.ndarray, bool]:
    """Rend la matrice de corrélation définie positive (valeurs propres bornées) ; indique si elle a été corrigée."""
    w, v = np.linalg.eigh(m)
    if np.all(w > 1e-10):
        return m, False
    w = np.maximum(w, 1e-6)
    c = v @ np.diag(w) @ v.T
    d = np.sqrt(np.diag(c))
    return c / np.outer(d, d), True


def uniformes_correlees(rng: np.random.Generator, n: int, rho_s: np.ndarray) -> tuple[np.ndarray, bool]:
    """n tirages de k uniformes dont les corrélations de rang approchent rho_s (copule gaussienne)."""
    k = rho_s.shape[0]
    corr, corrigee = matrice_valide(spearman_vers_pearson(rho_s))
    np.fill_diagonal(corr, 1.0)
    L = np.linalg.cholesky(corr)
    z = rng.standard_normal((n, k)) @ L.T
    u = stats.norm.cdf(z)
    return np.clip(u, 1e-12, 1 - 1e-12), corrigee
