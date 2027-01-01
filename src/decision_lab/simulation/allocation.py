"""Allocation d'un temps limité entre compétences et projets (Livraison 1).

Simulation hebdomadaire (52 semaines par défaut), vectorisée sur N futurs tirés
par Monte-Carlo. Toutes les stratégies voient **les mêmes futurs** (nombres
aléatoires communs) : les comparaisons sont appariées, et le regret se calcule
futur par futur.

Équations (une semaine t, pour chaque futur) — détaillées dans
docs/bibliotheque/08-simulations/allocation-du-temps.md :

1. Temps. H heures disponibles. Un imprévu survient avec la probabilité
   `p_imprevu` et réclame D ~ Exponentielle(moyenne `heures_imprevu`) heures.
   La stratégie garde une réserve r·H (r = `marge` pour la stratégie « marges »,
   0 sinon) et paie un surcoût o (`cout_replanification`) si elle replanifie.
   Absorbé par la réserve : min(D, rH). Débordement : D − min(D, rH), pris sur
   le travail prévu. Réserve inutilisée = repos.
2. Dispersion. k = nombre d'activités travaillées dans la semaine.
   Perte de fragmentation : min(0,5 ; `cout_fragmentation`·(k−1)) des heures.
   Reprendre une activité non travaillée la semaine précédente coûte
   `remise_en_route` heures.
3. Énergie E ∈ [0,05 ; 1]. Efficacité η = E : x = h·η heures effectives.
   E ← E + `recuperation`·(1−E) − `fatigue`·(heures travaillées + imprévus)/H
         − `stress`·débordement/H − `lassitude`·Σ_a w_a·min(1, s_a/8) + ε,
   s_a = semaines consécutives sur l'activité a, ε ~ Normale(0, `alea_energie`).
4. Compétences L ∈ ]0,1[. Pratique x_c = heures effectives directes
   + `transfert` × heures effectives des projets qui l'utilisent (pondérées).
   Vitesse k_c = vitesse × aléa lognormal × Π_prérequis min(1, L_pre/seuil)
   × (1 + Σ synergie·L_j).
   - rendements décroissants : L ← 1 − (1−L)·exp(−k_c·x_c)
   - courbe en S : logit L ← logit L + 4·k_c·x_c
   (même pente k_c en L≈0 pour la première, en L=0,5 pour la seconde).
   Oubli : q = min(1, x_c/entretien) ;
   L ← plancher + (L − plancher)·exp(−ln2·(1−q)/demi_vie).
5. Projets. Productivité π = `productivite_min` + (1 − productivite_min)·S,
   S = Σ poids·L (compétences requises). Avancement += x_p·π. Livré quand
   l'avancement atteint l'effort réel (effort estimé × `biais_duree` × aléa
   lognormal de dispersion `incertitude`·`incertitude_facteur`).
   Valeur à la livraison : V·(0,5 + 0,5·S)·(1 − pénalité si en retard).
   Projet inachevé en fin d'horizon : `valeur_partielle`·V·(0,5+0,5·S)·fraction faite.
6. Valeur totale = valeur des projets + Σ valeur_c·(L_final − L_initial).

Les stratégies ne voient que ce qu'une personne verrait : l'effort *estimé*
(pas l'effort réel tiré), leur énergie, leurs niveaux. Aucune ne connaît l'avenir.
"""

from __future__ import annotations

import copy
import math
from dataclasses import dataclass, field
from typing import Any

import numpy as np

STRATEGIES: dict[str, dict[str, str]] = {
    "concentration": {
        "libelle": "Concentration sur un seul projet",
        "regle": "Une seule activité à la fois : les projets par échéance croissante (puis ordre de saisie), "
        "jusqu'à leur livraison, puis les compétences une par une.",
    },
    "uniforme": {
        "libelle": "Répartition uniforme",
        "regle": "Chaque semaine, le temps est partagé également entre toutes les activités encore ouvertes "
        "(projets non livrés, compétences sous leur cible).",
    },
    "dynamique": {
        "libelle": "Priorisation dynamique",
        "regle": "Chaque semaine, un indice « valeur espérée par heure » (urgence des échéances comprise) est "
        "recalculé ; la semaine va à l'activité en tête, et on ne change d'activité que si une autre la dépasse "
        "nettement (×1,25). Replanifier coûte du temps.",
    },
    "alternance": {
        "libelle": "Alternance par périodes",
        "regle": "Des périodes de quelques semaines (4 par défaut) consacrées chacune à une seule activité, "
        "à tour de rôle.",
    },
    "marges": {
        "libelle": "Conservation de marges",
        "regle": "Une part du temps (20 % par défaut) reste en réserve pour absorber les imprévus ; le reste suit "
        "la même règle que la concentration (ainsi, l'écart entre les deux mesure l'effet de la seule réserve). "
        "La réserve inutilisée sert au repos.",
    },
}

# Paramètres globaux : valeur par défaut, libellé, bornes, statut épistémique.
PARAMETRES: dict[str, dict[str, Any]] = {
    "semaines": {"defaut": 52, "libelle": "Horizon (semaines)", "min": 4, "max": 104, "entier": True},
    "heures_semaine": {"defaut": 10.0, "libelle": "Heures disponibles par semaine", "min": 1, "max": 40},
    "p_imprevu": {"defaut": 0.25, "libelle": "Probabilité d'un imprévu dans la semaine", "min": 0, "max": 1},
    "heures_imprevu": {"defaut": 4.0, "libelle": "Durée moyenne d'un imprévu (h)", "min": 0, "max": 40},
    "cout_fragmentation": {"defaut": 0.05, "libelle": "Perte par activité supplémentaire dans la semaine",
                           "min": 0, "max": 0.5},
    "remise_en_route": {"defaut": 1.0, "libelle": "Heures de remise en route d'une activité reprise",
                        "min": 0, "max": 10},
    "cout_replanification": {"defaut": 0.5, "libelle": "Coût hebdomadaire de la replanification (h)",
                             "min": 0, "max": 5},
    "fatigue": {"defaut": 0.08, "libelle": "Fatigue d'une semaine pleine", "min": 0, "max": 0.5},
    "recuperation": {"defaut": 0.30, "libelle": "Récupération hebdomadaire (part de l'écart au repos)",
                     "min": 0.01, "max": 1},
    "stress": {"defaut": 0.10, "libelle": "Coût en énergie d'un imprévu qui déborde", "min": 0, "max": 1},
    "lassitude": {"defaut": 0.03, "libelle": "Lassitude : fatigue due à la même activité pendant 8 semaines et plus",
                  "min": 0, "max": 0.3},
    "alea_energie": {"defaut": 0.05, "libelle": "Aléa hebdomadaire d'énergie (écart-type)", "min": 0, "max": 0.5},
    "energie_initiale": {"defaut": 0.8, "libelle": "Énergie initiale", "min": 0.05, "max": 1},
    "courbe": {"defaut": "s", "libelle": "Forme de l'apprentissage", "choix": ["s", "decroissant"]},
    "transfert": {"defaut": 0.3, "libelle": "Part d'apprentissage par la pratique des projets", "min": 0, "max": 1},
    "productivite_min": {"defaut": 0.3, "libelle": "Productivité d'un débutant (part de celle d'un expert)",
                         "min": 0.05, "max": 1},
    "demi_vie_facteur": {"defaut": 1.0, "libelle": "Multiplicateur des demi-vies d'oubli", "min": 0.1, "max": 10},
    "valeur_competences_facteur": {"defaut": 1.0, "libelle": "Importance accordée aux compétences (multiplicateur)",
                                   "min": 0, "max": 5},
    "valeur_projets_facteur": {"defaut": 1.0, "libelle": "Importance accordée aux projets (multiplicateur)",
                               "min": 0, "max": 5},
    "valeur_energie": {"defaut": 0.0, "libelle": "Points accordés par point d'énergie moyenne préservée (0 à 100)",
                       "min": 0, "max": 3},
    "penalite_facteur": {"defaut": 1.0, "libelle": "Sévérité des échéances (0 : un retard ne coûte rien)",
                         "min": 0, "max": 1},
    "biais_duree": {"defaut": 1.0, "libelle": "Effort réel / effort estimé (médiane)", "min": 0.5, "max": 3},
    "incertitude_facteur": {"defaut": 1.0, "libelle": "Multiplicateur de l'incertitude sur les efforts",
                            "min": 0, "max": 3},
    "alea_apprentissage": {"defaut": 0.2, "libelle": "Dispersion de la vitesse d'apprentissage (lognormale)",
                           "min": 0, "max": 1},
    "valeur_partielle": {"defaut": 0.0, "libelle": "Valeur d'un projet inachevé (part de sa valeur au prorata)",
                         "min": 0, "max": 1},
    "marge": {"defaut": 0.2, "libelle": "Réserve de la stratégie « marges »", "min": 0, "max": 0.8},
    "hysteresis": {"defaut": 1.25, "libelle": "Priorisation : écart d'indice nécessaire pour changer d'activité",
                   "min": 1, "max": 5},
    "periode": {"defaut": 4, "libelle": "Durée d'une période d'alternance (semaines)", "min": 1, "max": 26,
                "entier": True},
    "seuil_epuisement": {"defaut": 0.3, "libelle": "Seuil d'épuisement (énergie)", "min": 0.05, "max": 0.9},
}


@dataclass
class Competence:
    id: str
    libelle: str
    niveau_initial: float = 0.2
    vitesse: float = 0.01
    demi_vie: float = 12.0
    entretien: float = 1.0
    plancher: float = 0.05
    cible: float = 0.85
    valeur: float = 30.0
    prerequis: dict[str, float] = field(default_factory=dict)
    synergies: dict[str, float] = field(default_factory=dict)


@dataclass
class Projet:
    id: str
    libelle: str
    effort: float = 100.0
    valeur: float = 50.0
    echeance: int | None = None
    penalite_retard: float = 0.5
    incertitude: float = 0.3
    valeur_partielle: float | None = None  # None : paramètre global
    competences: dict[str, float] = field(default_factory=dict)


@dataclass
class Modele:
    competences: list[Competence]
    projets: list[Projet]
    p: dict[str, Any]

    @property
    def C(self) -> int:
        return len(self.competences)

    @property
    def P(self) -> int:
        return len(self.projets)

    @property
    def A(self) -> int:
        return self.P + self.C


class ErreurModele(ValueError):
    pass


def _borne(nom: str, v: Any) -> Any:
    spec = PARAMETRES[nom]
    if "choix" in spec:
        if v not in spec["choix"]:
            raise ErreurModele(f"{nom} : valeur {v!r} hors de {spec['choix']}")
        return v
    try:
        v = float(v)
    except (TypeError, ValueError) as e:
        raise ErreurModele(f"{nom} : nombre attendu") from e
    if not math.isfinite(v) or v < spec["min"] or v > spec["max"]:
        raise ErreurModele(f"{nom} : {v} hors de [{spec['min']}, {spec['max']}]")
    return int(round(v)) if spec.get("entier") else v


def construire(situation: dict[str, Any], surcharges: dict[str, Any] | None = None) -> Modele:
    """Valide une situation (format exemples/parcours-temps/situation.json) et applique des surcharges."""
    p = {k: s["defaut"] for k, s in PARAMETRES.items()}
    for source in (situation.get("parametres") or {}, surcharges or {}):
        for k, v in source.items():
            if k not in PARAMETRES:
                raise ErreurModele(f"paramètre inconnu : {k}")
            p[k] = _borne(k, v)
    champs_c = set(Competence.__dataclass_fields__)
    champs_p = set(Projet.__dataclass_fields__)
    comps = [Competence(**{k: v for k, v in c.items() if k in champs_c}) for c in situation.get("competences", [])]
    projs = [Projet(**{k: v for k, v in q.items() if k in champs_p}) for q in situation.get("projets", [])]
    if not comps and not projs:
        raise ErreurModele("il faut au moins une compétence ou un projet")
    if len(comps) + len(projs) > 12:
        raise ErreurModele("au plus 12 activités")
    ids = [c.id for c in comps] + [q.id for q in projs]
    if len(set(ids)) != len(ids):
        raise ErreurModele("identifiants d'activités en double")
    cids = {c.id for c in comps}
    for c in comps:
        if not (0 < c.niveau_initial < 1) or not (0 < c.cible <= 1) or c.vitesse < 0 or c.demi_vie <= 0:
            raise ErreurModele(f"compétence {c.id} : paramètres invalides")
        if not 0 <= c.plancher < 1 or c.entretien < 0:
            raise ErreurModele(f"compétence {c.id} : plancher ou entretien invalide")
        for r in (*c.prerequis, *c.synergies):
            if r not in cids or r == c.id:
                raise ErreurModele(f"compétence {c.id} : référence inconnue {r}")
    for q in projs:
        if q.effort <= 0 or q.valeur < 0 or not 0 <= q.penalite_retard <= 1 or q.incertitude < 0:
            raise ErreurModele(f"projet {q.id} : paramètres invalides")
        for r in q.competences:
            if r not in cids:
                raise ErreurModele(f"projet {q.id} : compétence inconnue {r}")
    return Modele(comps, projs, p)


# ---------------------------------------------------------------- mécanismes

def apprendre(L: np.ndarray, k: np.ndarray, x: np.ndarray, courbe: str) -> np.ndarray:
    """Niveau après x heures effectives à la vitesse k (voir équation 4)."""
    if courbe == "decroissant":
        return 1.0 - (1.0 - L) * np.exp(-k * x)
    Lc = np.clip(L, 1e-4, 1 - 1e-4)
    return 1.0 / (1.0 + np.exp(-(np.log(Lc / (1 - Lc)) + 4.0 * k * x)))


def oublier(L: np.ndarray, pratique: np.ndarray, entretien: np.ndarray, demi_vie: np.ndarray,
            plancher: np.ndarray) -> np.ndarray:
    with np.errstate(divide="ignore", invalid="ignore"):
        q = np.where(entretien > 0, np.minimum(1.0, pratique / np.where(entretien > 0, entretien, 1.0)), 1.0)
    taux = math.log(2) * (1.0 - q) / demi_vie
    return np.where(L > plancher, plancher + (L - plancher) * np.exp(-taux), L)


@dataclass
class Tirages:
    """Aléas d'un lot de futurs, partagés par toutes les stratégies."""
    u_imprevu: np.ndarray      # (N, T) uniformes : imprévu si u < p_imprevu
    d_imprevu: np.ndarray      # (N, T) durées standard Exp(1)
    eps_energie: np.ndarray    # (N, T) Normale(0,1)
    z_effort: np.ndarray       # (N, P) Normale(0,1)
    z_vitesse: np.ndarray      # (N, C) Normale(0,1)

    @property
    def N(self) -> int:
        return self.u_imprevu.shape[0]


def tirer(m: Modele, n: int, graine: int) -> Tirages:
    rng = np.random.default_rng(graine)
    T = m.p["semaines"]
    return Tirages(rng.random((n, T)), rng.exponential(1.0, (n, T)), rng.standard_normal((n, T)),
                   rng.standard_normal((n, m.P)), rng.standard_normal((n, m.C)))


def tirages_moyens(m: Modele) -> Tirages:
    """Futur « moyen » déterministe : imprévus étalés à leur espérance, aucun aléa."""
    T = m.p["semaines"]
    # u = 0 et d = p·1 / 1 → demande hebdomadaire = p·heures_imprevu (traité dans simuler via drapeau).
    return Tirages(np.full((1, T), -1.0), np.full((1, T), m.p["p_imprevu"]), np.zeros((1, T)),
                   np.zeros((1, m.P)), np.zeros((1, m.C)))


# ---------------------------------------------------------------- simulation

@dataclass
class Etat:
    L: np.ndarray          # (N, C)
    prog: np.ndarray       # (N, P) avancement
    livre: np.ndarray      # (N, P) semaine de livraison (-1 sinon)
    valeur_p: np.ndarray   # (N, P) valeur obtenue
    E: np.ndarray          # (N,)
    dernier: np.ndarray    # (N, A) bool : travaillé la semaine précédente
    pointeur: np.ndarray   # (N,) int : activité courante de l'alternance
    t: int = 0


def _ordre_projets(m: Modele) -> list[int]:
    return sorted(range(m.P), key=lambda i: (m.projets[i].echeance is None, m.projets[i].echeance or 0, i))


class Simulateur:
    def __init__(self, m: Modele):
        self.m = m
        p = m.p
        self.H = float(p["heures_semaine"])
        self.W = np.zeros((m.P, m.C))  # poids compétences par projet (normalisés)
        cidx = {c.id: j for j, c in enumerate(m.competences)}
        self.cidx = cidx
        for i, q in enumerate(m.projets):
            tot = sum(q.competences.values())
            for cid, w in q.competences.items():
                if tot > 0:
                    self.W[i, cidx[cid]] = w / tot
        self.eff_nom = np.array([q.effort for q in m.projets])
        self.V = np.array([q.valeur for q in m.projets]) * p["valeur_projets_facteur"]
        self.pen = np.array([q.penalite_retard for q in m.projets]) * p["penalite_facteur"]
        self.vpart = np.array([p["valeur_partielle"] if q.valeur_partielle is None else q.valeur_partielle
                               for q in m.projets])
        self.ech = np.array([q.echeance if q.echeance is not None else 10**6 for q in m.projets], dtype=float)
        self.vit = np.array([c.vitesse for c in m.competences])
        self.dv = np.array([c.demi_vie for c in m.competences]) * p["demi_vie_facteur"]
        self.ent = np.array([c.entretien for c in m.competences])
        self.pla = np.array([c.plancher for c in m.competences])
        self.cib = np.array([c.cible for c in m.competences])
        self.valc = np.array([c.valeur for c in m.competences]) * p["valeur_competences_facteur"]
        self.fe = float(p["valeur_energie"])
        self.L0 = np.array([c.niveau_initial for c in m.competences])
        self.ordre = _ordre_projets(m) + [m.P + j for j in range(m.C)]

    # --- grandeurs observables par les stratégies
    def niveau_projets(self, L: np.ndarray) -> np.ndarray:
        """S (N, P) : maîtrise des compétences requises ; 1 si le projet n'en requiert aucune."""
        S = L @ self.W.T if self.m.C else np.zeros((L.shape[0], self.m.P))
        sans = self.W.sum(axis=1) == 0
        S[:, sans] = 1.0
        return S

    def vitesse(self, L: np.ndarray, mult: np.ndarray) -> np.ndarray:
        k = self.vit * mult
        for j, c in enumerate(self.m.competences):
            f = np.ones(L.shape[0])
            for pid, seuil in c.prerequis.items():
                f *= np.minimum(1.0, L[:, self.cidx[pid]] / max(seuil, 1e-9))
            s = np.ones(L.shape[0])
            for sid, coef in c.synergies.items():
                s += coef * L[:, self.cidx[sid]]
            k[:, j] = k[:, j] * f * s
        return k

    def actifs(self, e: Etat) -> np.ndarray:
        return np.concatenate([e.livre < 0, e.L < self.cib], axis=1)

    def productivite(self, S: np.ndarray) -> np.ndarray:
        pm = self.m.p["productivite_min"]
        return pm + (1 - pm) * S

    # --- stratégies : renvoient (poids (N,A), réserve r, surcoût o)
    def indices(self, e: Etat, mult_obs: np.ndarray) -> np.ndarray:
        m, p = self.m, self.m.p
        N = e.E.shape[0]
        T = p["semaines"]
        S = self.niveau_projets(e.L)
        pi = self.productivite(S)
        cap = self.H * np.maximum(e.E, 0.2)[:, None] * pi  # avancement hebdomadaire espéré
        reste = np.maximum(0.1 * self.eff_nom, self.eff_nom - e.prog) / pi  # heures de son temps (estimées)
        sem_ech = self.ech - e.t
        urg = np.where(sem_ech > 0, np.clip((np.maximum(0.1 * self.eff_nom, self.eff_nom - e.prog))
                                            / (np.maximum(sem_ech, 1) * cap), 0, 2), 0.0)
        veff = np.where(sem_ech > 0, self.V, self.V * (1 - self.pen))
        faisable = np.where(reste * np.maximum(e.E, 0.2)[:, None] <= self.H * (T - e.t), 1.0, 0.2)
        k = self.vitesse(e.L, mult_obs)
        gain = apprendre(e.L, k, np.maximum(e.E, 0.2)[:, None] * np.ones((N, m.C)), p["courbe"]) - e.L
        # Valeur d'un point de compétence : sa valeur propre + son effet sur la qualité des projets ouverts.
        ouverts = (e.livre < 0).astype(float)
        val_pt = self.valc + 0.5 * (ouverts * self.V) @ self.W
        idx_c = gain * val_pt
        idx_p = veff * (0.5 + 0.5 * S) * (1 + urg) * faisable / reste
        # Une heure de projet entraîne aussi les compétences utilisées (transfert).
        idx_p = idx_p + p["transfert"] * (idx_c @ self.W.T)
        return np.concatenate([idx_p, idx_c], axis=1)

    def poids(self, nom: str, e: Etat, mult_obs: np.ndarray) -> tuple[np.ndarray, float, float]:
        m, p = self.m, self.m.p
        N = e.E.shape[0]
        act = self.actifs(e)
        w = np.zeros((N, m.A))
        if nom == "uniforme":
            n = act.sum(axis=1, keepdims=True)
            w = np.where(n > 0, act / np.maximum(n, 1), 0.0)
            return w, 0.0, 0.0
        if nom in ("concentration", "marges"):
            choisi = np.full(N, -1)
            for a in reversed(self.ordre):
                choisi = np.where(act[:, a], a, choisi)
            ok = choisi >= 0
            w[np.nonzero(ok)[0], choisi[ok]] = 1.0
            return w, (p["marge"] if nom == "marges" else 0.0), 0.0
        if nom == "alternance":
            per = p["periode"]
            pos = {a: r for r, a in enumerate(self.ordre)}
            rang = np.array([pos[a] for a in range(m.A)])
            cour = e.pointeur
            change = (e.t % per == 0) | (cour < 0)
            cour_ok = np.where(cour >= 0, act[np.arange(N), np.maximum(cour, 0)], False)
            change = change | ~cour_ok
            # prochaine activité ouverte après l'actuelle dans l'ordre de rotation
            depart = np.where(cour >= 0, rang[np.maximum(cour, 0)], -1)
            nouveau = np.full(N, -1)
            for dec in range(m.A, 0, -1):
                r = (depart + dec) % m.A
                a = np.array(self.ordre)[r]
                nouveau = np.where(act[np.arange(N), a], a, nouveau)
            if e.t == 0:
                # première période : première activité ouverte de l'ordre
                premier = np.full(N, -1)
                for a in reversed(self.ordre):
                    premier = np.where(act[:, a], a, premier)
                nouveau = premier
            cour = np.where(change, nouveau, cour)
            e.pointeur = cour
            ok = cour >= 0
            w[np.nonzero(ok)[0], cour[ok]] = 1.0
            return w, 0.0, 0.0
        if nom == "dynamique":
            # Toute la semaine va à l'activité d'indice le plus élevé ; on ne quitte l'activité en cours
            # que si une autre la dépasse d'un facteur `hysteresis` (sinon on papillonnerait).
            idx = np.where(act, self.indices(e, mult_obs), -np.inf)
            lignes = np.arange(N)
            meilleur = np.argmax(idx, axis=1)
            cour = e.pointeur
            cour_ok = (cour >= 0) & act[lignes, np.maximum(cour, 0)]
            idx_cour = np.where(cour_ok, idx[lignes, np.maximum(cour, 0)], -np.inf)
            garder = cour_ok & (idx[lignes, meilleur] <= p["hysteresis"] * idx_cour)
            choisi = np.where(garder, cour, meilleur)
            ok = np.isfinite(idx[lignes, choisi])
            choisi = np.where(ok, choisi, -1)
            e.pointeur = choisi
            w[lignes[ok], choisi[ok]] = 1.0
            return w, 0.0, p["cout_replanification"]
        raise ErreurModele(f"stratégie inconnue : {nom}")

    def executer(self, nom: str, tir: Tirages, moyen: bool = False, trace: bool = False) -> dict[str, Any]:
        m, p = self.m, self.m.p
        N, T, H = tir.N, p["semaines"], self.H
        sig = np.array([q.incertitude for q in m.projets]) * p["incertitude_facteur"]
        eff_reel = self.eff_nom * p["biais_duree"] * np.exp(sig * tir.z_effort)
        mult = np.exp(p["alea_apprentissage"] * tir.z_vitesse)
        mult_obs = np.ones_like(mult)  # la personne ne connaît pas sa vitesse réelle à l'avance
        e = Etat(L=np.tile(self.L0, (N, 1)).astype(float), prog=np.zeros((N, m.P)), livre=np.full((N, m.P), -1),
                 valeur_p=np.zeros((N, m.P)), E=np.full(N, float(p["energie_initiale"])),
                 dernier=np.zeros((N, m.A), bool), pointeur=np.full(N, -1))
        consec = np.zeros((N, m.A))  # semaines consécutives passées sur chaque activité
        cumul = {k: np.zeros(N) for k in ("imprevus", "fragmentation", "remise", "replanification",
                                          "fatigue", "productives", "repos", "debordement")}
        serie_E = np.zeros((N, T))
        serie_V = np.zeros((N, T))
        serie_L = np.zeros((N, T))
        heures_trace = np.zeros((T, m.A)) if trace else None
        for t in range(T):
            e.t = t
            w, r, o = self.poids(nom, e, mult_obs)
            if moyen:
                D = np.full(N, p["p_imprevu"] * p["heures_imprevu"])
            else:
                D = np.where(tir.u_imprevu[:, t] < p["p_imprevu"], p["heures_imprevu"] * tir.d_imprevu[:, t], 0.0)
            D = np.minimum(D, H)
            rien = w.sum(axis=1) == 0
            o_eff = np.where(rien, 0.0, o)
            reserve = r * H
            absorbe = np.minimum(D, reserve)
            deb = D - absorbe
            travail = np.maximum(0.0, H - reserve - o_eff - deb)
            travail = np.where(rien, 0.0, travail)
            k_act = (w > 0).sum(axis=1)
            frag = np.minimum(0.5, p["cout_fragmentation"] * np.maximum(k_act - 1, 0))
            h = travail[:, None] * w * (1 - frag)[:, None]
            nouveau = (w > 0) & ~e.dernier & (t > 0)
            remise = np.minimum(h, p["remise_en_route"] * nouveau)
            h = h - remise
            eta = e.E
            x = h * eta[:, None]
            # compétences
            xp, xc = x[:, :m.P], x[:, m.P:]
            if m.C:
                pratique = xc + p["transfert"] * xp @ self.W
                e.L = oublier(e.L, pratique, self.ent, self.dv, self.pla)
                k = self.vitesse(e.L, mult)
                e.L = apprendre(e.L, k, pratique, p["courbe"])
            # projets (productivité évaluée après l'apprentissage de la semaine)
            if m.P:
                S = self.niveau_projets(e.L)
                e.prog = e.prog + xp * self.productivite(S)
                fini = (e.livre < 0) & (e.prog >= eff_reel - 1e-9)
                retard = t + 1 > self.ech
                val = self.V * (0.5 + 0.5 * S) * np.where(retard, 1 - self.pen, 1.0)
                e.valeur_p = np.where(fini, val, e.valeur_p)
                e.livre = np.where(fini, t + 1, e.livre)
            # énergie
            effort_h = travail + o_eff + D
            bruit = 0.0 if moyen else p["alea_energie"] * tir.eps_energie[:, t]
            monotonie = (w * np.minimum(1.0, (consec + (w > 0)) / 8.0)).sum(axis=1)
            e.E = np.clip(e.E + p["recuperation"] * (1 - e.E) - p["fatigue"] * effort_h / H
                          - p["stress"] * deb / H - p["lassitude"] * monotonie + bruit, 0.05, 1.0)
            e.dernier = w > 0
            consec = np.where(w > 0, consec + 1, 0.0)
            # bilan des heures
            cumul["imprevus"] += D
            cumul["debordement"] += deb
            cumul["fragmentation"] += travail * frag
            cumul["remise"] += remise.sum(axis=1)
            cumul["replanification"] += o_eff
            cumul["fatigue"] += (h * (1 - eta[:, None])).sum(axis=1)
            cumul["productives"] += x.sum(axis=1)
            cumul["repos"] += np.maximum(0.0, H - travail - o_eff - D)
            serie_E[:, t] = e.E
            serie_L[:, t] = e.L.mean(axis=1) if m.C else 0.0
            serie_V[:, t] = e.valeur_p.sum(axis=1) + ((e.L - self.L0) * self.valc).sum(axis=1)
            if trace:
                heures_trace[t] = h[0]
        partiel = np.zeros(N)
        if m.P:
            S = self.niveau_projets(e.L)
            frac = np.clip(e.prog / eff_reel, 0, 1)
            partiel = (np.where(e.livre < 0, self.vpart * self.V * (0.5 + 0.5 * S) * frac, 0.0)).sum(axis=1)
        val_comp = ((e.L - self.L0) * self.valc).sum(axis=1) if m.C else np.zeros(N)
        val_proj = e.valeur_p.sum(axis=1) + partiel
        val_ener = self.fe * serie_E.mean(axis=1) * 100
        valeur = val_proj + val_comp + val_ener
        res = {
            "valeur": valeur,
            "projets_livres": (e.livre >= 0).sum(axis=1).astype(float),
            "competences": (e.L.mean(axis=1) * 100) if m.C else np.zeros(N),
            "energie": serie_E.mean(axis=1) * 100,
            "epuisement": (serie_E < p["seuil_epuisement"]).sum(axis=1).astype(float),
            "_livre": e.livre, "_L": e.L, "_bilan": cumul,
            "_composition": {"projets": val_proj, "competences": val_comp, "energie": val_ener},
            "_serie_E": serie_E, "_serie_V": serie_V, "_serie_L": serie_L,
            "_eff_reel": eff_reel, "_mult": mult,
        }
        if trace:
            res["_heures"] = heures_trace
        return res


# ---------------------------------------------------------------- synthèse

QUANTILES = (0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95)
INDICATEURS = {
    "valeur": {"libelle": "Valeur totale créée", "unite": "points", "sens": "max"},
    "projets_livres": {"libelle": "Projets livrés", "unite": "projets", "sens": "max"},
    "competences": {"libelle": "Niveau moyen final des compétences", "unite": "/100", "sens": "max"},
    "energie": {"libelle": "Énergie moyenne sur l'horizon", "unite": "/100", "sens": "max"},
    "epuisement": {"libelle": "Semaines d'épuisement", "unite": "semaines", "sens": "min"},
    "regret": {"libelle": "Regret (écart à la meilleure stratégie dans le même futur)", "unite": "points",
               "sens": "min"},
}


def resume(x: np.ndarray) -> dict[str, float]:
    n = len(x)
    q = np.quantile(x, QUANTILES)
    et = float(np.std(x, ddof=1)) if n > 1 else 0.0
    return {"moyenne": float(np.mean(x)), "ecart_type": et, "erreur_moyenne": et / math.sqrt(n) if n else 0.0,
            "min": float(np.min(x)), "max": float(np.max(x)),
            **{f"p{int(round(a * 100))}": float(v) for a, v in zip(QUANTILES, q)}}


def histogramme(x: np.ndarray, classes: int = 24, bornes: tuple[float, float] | None = None) -> dict[str, list]:
    lo, hi = bornes or (float(np.min(x)), float(np.max(x)))
    if hi <= lo:
        hi = lo + 1.0
    c, b = np.histogram(x, bins=classes, range=(lo, hi))
    return {"bornes": [float(v) for v in b], "effectifs": [int(v) for v in c]}


def _rangs(x: np.ndarray) -> np.ndarray:
    from scipy.stats import rankdata
    return rankdata(x)


def spearman(x: np.ndarray, y: np.ndarray) -> float:
    """Corrélation de rang de Spearman (0 si l'une des deux séries est constante)."""
    rx, ry = _rangs(x), _rangs(y)
    if np.ptp(rx) == 0 or np.ptp(ry) == 0:
        return 0.0
    with np.errstate(invalid="ignore", divide="ignore"):
        r = np.corrcoef(rx, ry)[0, 1]
    return float(r) if np.isfinite(r) else 0.0


def facteurs(m: Modele, tir: Tirages, res: dict[str, Any]) -> list[dict[str, Any]]:
    """Facteurs aléatoires de chaque futur, et leur lien (rang) avec la valeur."""
    p = m.p
    imprevus = np.where(tir.u_imprevu < p["p_imprevu"], p["heures_imprevu"] * tir.d_imprevu, 0.0).sum(axis=1)
    f = [("imprevus", "Heures d'imprévus dans l'année", imprevus),
         ("alea_energie", "Aléas d'énergie cumulés", tir.eps_energie.sum(axis=1))]
    for i, q in enumerate(m.projets):
        f.append((f"effort:{q.id}", f"Effort réel de « {q.libelle} »", res["_eff_reel"][:, i]))
    for j, c in enumerate(m.competences):
        f.append((f"vitesse:{c.id}", f"Vitesse d'apprentissage en « {c.libelle} »", res["_mult"][:, j]))
    sortie = []
    for fid, lib, v in f:
        if np.std(v) == 0:
            continue
        sortie.append({"id": fid, "libelle": lib, "rho_spearman": spearman(v, res["valeur"])})
    sortie.sort(key=lambda d: -abs(d["rho_spearman"]))
    return sortie


def comparer(situation: dict[str, Any], surcharges: dict[str, Any] | None = None,
             strategies: list[str] | None = None, tirages: int = 2000, graine: int = 2027,
             objectif_projets: int | None = None, series: bool = True) -> dict[str, Any]:
    """Simulation Monte-Carlo de plusieurs stratégies sur les mêmes futurs. Renvoie l'enveloppe du contrat §2."""
    m = construire(situation, surcharges)
    strategies = strategies or list(STRATEGIES)
    for s in strategies:
        if s not in STRATEGIES:
            raise ErreurModele(f"stratégie inconnue : {s}")
    tirages = int(tirages)
    if tirages < 10:
        raise ErreurModele("au moins 10 tirages")
    sim = Simulateur(m)
    tir = tirer(m, tirages, graine)
    brut = {s: sim.executer(s, tir) for s in strategies}
    ref = {s: sim.executer(s, tirages_moyens(m), moyen=True, trace=True) for s in strategies}
    mat = np.stack([brut[s]["valeur"] for s in strategies])  # (S, N)
    meilleur = mat.max(axis=0)
    gagnant = mat.argmax(axis=0)
    obj = objectif_projets if objectif_projets is not None else max(1, math.ceil(m.P / 2))
    vals = {s: brut[s]["valeur"] for s in strategies}
    lo = float(min(np.quantile(v, 0.005) for v in vals.values()))
    hi = float(max(np.quantile(v, 0.995) for v in vals.values()))
    sortie: dict[str, Any] = {}
    for i, s in enumerate(strategies):
        b = brut[s]
        b["regret"] = meilleur - b["valeur"]
        succes = (b["projets_livres"] >= obj) & (b["epuisement"] <= 8)
        ind = {k: resume(b[k]) for k in INDICATEURS}
        ind["valeur"]["histogramme"] = histogramme(b["valeur"], bornes=(lo, hi))
        bilan = {k: float(np.mean(v)) for k, v in b["_bilan"].items()}
        r = ref[s]
        entree = {
            "libelle": STRATEGIES[s]["libelle"], "regle": STRATEGIES[s]["regle"],
            "indicateurs": ind,
            "p_meilleure": float(np.mean(gagnant == i)),
            "p_succes": float(np.mean(succes)),
            "livraison_par_projet": {q.id: float(np.mean(b["_livre"][:, j] >= 0)) for j, q in enumerate(m.projets)},
            "semaine_livraison_mediane": {
                q.id: (float(np.median(b["_livre"][b["_livre"][:, j] >= 0, j])) if np.any(b["_livre"][:, j] >= 0)
                       else None) for j, q in enumerate(m.projets)},
            "niveaux_finaux": {c.id: resume(b["_L"][:, j] * 100) for j, c in enumerate(m.competences)},
            "bilan_heures": bilan,
            "composition_valeur": {k: float(np.mean(v)) for k, v in b["_composition"].items()},
            "p_meilleure_erreur": float(math.sqrt(max(np.mean(gagnant == i) * (1 - np.mean(gagnant == i)), 1e-12) / len(gagnant))),
            "facteurs": facteurs(m, tir, b),
            "reference": {
                "description": "Futur moyen déterministe (imprévus étalés à leur espérance, aucun aléa).",
                "valeur": float(r["valeur"][0]),
                "heures": [[round(float(v), 3) for v in ligne] for ligne in r["_heures"]],
                "energie": [round(float(v), 4) for v in r["_serie_E"][0]],
                "livraisons": {q.id: int(r["_livre"][0, j]) for j, q in enumerate(m.projets)},
            },
        }
        if series:
            entree["series"] = {
                nom: {f"p{int(a * 100)}": [round(float(v), 3) for v in np.quantile(b[cle], a, axis=0)]
                      for a in (0.1, 0.5, 0.9)}
                for nom, cle in (("energie", "_serie_E"), ("valeur", "_serie_V"), ("competences", "_serie_L"))
            }
        sortie[s] = entree
    # Écarts appariés entre stratégies (même futur) : différence moyenne et son erreur.
    ecarts = []
    for i, a in enumerate(strategies):
        for j, c in enumerate(strategies):
            if j <= i:
                continue
            d = mat[i] - mat[j]
            em = float(np.std(d, ddof=1) / math.sqrt(len(d)))
            ecarts.append({"a": a, "b": c, "moyenne": float(np.mean(d)), "erreur": em,
                           "p_a_meilleure": float(np.mean(d > 0)), "distinct": bool(abs(np.mean(d)) > 2 * em)})
    activites = [{"id": q.id, "libelle": q.libelle, "genre": "projet"} for q in m.projets] + \
                [{"id": c.id, "libelle": c.libelle, "genre": "competence"} for c in m.competences]
    fragile = _maillon_faible(situation)
    return {
        "resultat": {"strategies": sortie, "ecarts": ecarts, "activites": activites,
                     "parametres": m.p, "objectif_projets": obj, "indicateurs": INDICATEURS},
        "hypotheses": hypotheses(m),
        "limites": LIMITES,
        "avertissements": _avertissements(m, tirages, ecarts),
        "graine": graine,
        "tirages": tirages,
        **({"maillon_faible": fragile} if fragile else {}),
    }


_ORDRE_STATUT = ["intuition", "hypothese", "incertain", "observation", "demontre", "fait"]


def _maillon_faible(situation: dict[str, Any]) -> dict[str, Any] | None:
    pire = None
    for h in situation.get("hypotheses", []):
        st = h.get("statut")
        if st in _ORDRE_STATUT and (pire is None or _ORDRE_STATUT.index(st) < _ORDRE_STATUT.index(pire["statut"])):
            pire = {"ref": h.get("id"), "libelle": h.get("texte"), "statut": st}
    return pire


def hypotheses(m: Modele) -> list[str]:
    p = m.p
    return [
        f"{p['heures_semaine']:g} h disponibles par semaine pendant {p['semaines']} semaines.",
        f"Un imprévu a {p['p_imprevu']:.0%} de chances de survenir chaque semaine et dure en moyenne "
        f"{p['heures_imprevu']:g} h (loi exponentielle).",
        f"Travailler sur k activités dans la semaine fait perdre {p['cout_fragmentation']:.0%} par activité "
        f"supplémentaire ; reprendre une activité coûte {p['remise_en_route']:g} h.",
        f"L'efficacité est proportionnelle à l'énergie ; une semaine pleine fatigue de {p['fatigue']:g}, "
        f"la récupération comble {p['recuperation']:.0%} de l'écart au repos chaque semaine.",
        "Apprentissage " + ("en courbe en S (démarrage lent)" if p["courbe"] == "s" else
                            "à rendements décroissants") + ", oubli exponentiel sans pratique d'entretien.",
        f"Les projets entraînent les compétences qu'ils utilisent (transfert {p['transfert']:.0%}).",
        f"Effort réel = effort estimé × {p['biais_duree']:g} × aléa lognormal propre à chaque projet.",
        "Un projet inachevé rapporte une part de sa valeur au prorata de l'avancement "
        f"(par défaut {p['valeur_partielle']:.0%}, ou la part propre au projet).",
        "Valeurs des projets et des compétences : pondérations subjectives, en « points ».",
    ]


LIMITES = [
    "Les équations sont des choix de modélisation plausibles, non des lois mesurées : aucune n'a été calibrée "
    "sur des données réelles.",
    "La valeur en « points » additionne des choses incommensurables (un projet livré, un niveau en anglais) : "
    "changer les pondérations peut changer le classement.",
    "Les stratégies sont des règles mécaniques ; une personne réelle adapte sa stratégie en cours de route.",
    "La motivation, l'intérêt, la santé, les relations, l'apprentissage par l'échec ne sont pas représentés.",
    "Les aléas sont indépendants d'une semaine à l'autre (pas de période de crise durable).",
    "Des milliers de futurs tirés d'hypothèses fragiles restent fragiles : la dispersion affichée mesure "
    "l'incertitude dans le modèle, pas l'incertitude sur le modèle.",
]


def _avertissements(m: Modele, n: int, ecarts: list[dict[str, Any]]) -> list[str]:
    a = []
    if n < 500:
        a.append(f"Seulement {n} tirages : les quantiles extrêmes sont peu fiables.")
    proches = [f"{e['a']} / {e['b']}" for e in ecarts if not e["distinct"]]
    if proches:
        a.append("Écarts moyens non distinguables de l'erreur de Monte-Carlo (±2 erreurs) : " + ", ".join(proches))
    return a


# ---------------------------------------------------------------- balayage

# Situations nommées d'Inès, toutes au même rang : aucune n'est « la » réalité. Elles ont été écrites
# comme des années plausibles, puis simulées ; elles n'ont pas été ajustées pour faire gagner une stratégie.
SITUATIONS: dict[str, dict[str, Any]] = {
    "reference": {"libelle": "Hypothèses de départ",
                  "description": "Les hypothèses du fichier de situation d'Inès, sans modification.",
                  "surcharges": {}},
    "echeances": {"libelle": "Échéances strictes, efforts sous-estimés",
                  "description": "Un retard fait perdre toute la valeur d'un projet, un projet inachevé ne vaut rien, "
                                 "et les efforts réels dépassent les estimations de 20 %.",
                  "surcharges": {"penalite_facteur": 1.0, "valeur_partielle": 0.0, "biais_duree": 1.2}},
    "apprentissage": {"libelle": "Année d'apprentissage",
                      "description": "Inès vise surtout à progresser : les compétences comptent trois fois plus, "
                                     "les projets moitié moins, les échéances sont souples.",
                      "surcharges": {"valeur_competences_facteur": 3, "valeur_projets_facteur": 0.5,
                                     "penalite_facteur": 0.3}},
    "chargee": {"libelle": "Période chargée et imprévisible",
                "description": "Un imprévu une semaine sur deux, plus long, et une fatigue et un stress plus forts.",
                "surcharges": {"p_imprevu": 0.5, "heures_imprevu": 6, "stress": 0.4, "fatigue": 0.14}},
    "differe": {"libelle": "Projets longs à rendement différé",
                "description": "Les efforts sont 50 % plus longs que prévu, mais un projet avancé garde de la valeur "
                               "et les échéances sont souples ; la monotonie pèse davantage.",
                "surcharges": {"biais_duree": 1.5, "valeur_partielle": 0.6, "penalite_facteur": 0.2,
                               "lassitude": 0.08}},
}


def conditions(situation: dict[str, Any], surcharges: dict[str, Any] | None = None, tirages: int = 800,
               graine: int = 2027) -> dict[str, Any]:
    """Classement par valeur moyenne dans chaque situation nommée (mêmes futurs, mêmes réglages de valeur)."""
    sortie = {}
    for cle, sit in SITUATIONS.items():
        sur = {**sit["surcharges"], **(surcharges or {})}
        r = comparer(situation, surcharges=sur, tirages=tirages, graine=graine, series=False)["resultat"]
        moy = sorted(((v["indicateurs"]["valeur"]["moyenne"], k) for k, v in r["strategies"].items()), reverse=True)
        (v1, s1), (v2, s2) = moy[0], moy[1]
        e = next(x for x in r["ecarts"] if {x["a"], x["b"]} == {s1, s2})
        sortie[cle] = {"libelle": sit["libelle"], "description": sit["description"], "surcharges": sit["surcharges"],
                       "classement": [{"strategie": k, "moyenne": v} for v, k in moy],
                       "en_tete": s1, "second": s2, "ecart": v1 - v2, "erreur": e["erreur"],
                       "distinct": e["distinct"]}
    return {"resultat": sortie,
            "hypotheses": ["Les réglages de valeur choisis par l'utilisateur s'appliquent à toutes les situations."],
            "limites": ["Cinq situations parmi une infinité : elles montrent que le classement dépend des conditions, "
                        "pas lequel est vrai pour vous."],
            "avertissements": [], "graine": graine, "tirages": tirages}


# Hypothèses testées pour « ce classement dépend surtout de… » (les préférences de valeur en sont exclues :
# ce sont des choix, pas des hypothèses sur le monde).
HYPOTHESES_FRAGILES = ["valeur_partielle", "cout_fragmentation", "p_imprevu", "heures_imprevu", "heures_semaine",
                       "penalite_facteur", "biais_duree", "fatigue", "stress", "lassitude", "remise_en_route"]


def dependance(situation: dict[str, Any], surcharges: dict[str, Any] | None = None, tirages: int = 600,
               graine: int = 2027, facteur: float = 0.5) -> dict[str, Any]:
    """Pour chaque hypothèse, variation de ± facteur (bornée) : que devient l'écart entre la tête et la suivante ?

    L'hypothèse dont une variation réduit le plus cet écart (ou change la tête) est celle dont le classement dépend
    surtout. Mêmes futurs pour toutes les variantes (nombres aléatoires communs).
    """
    base_sur = dict(surcharges or {})
    m0 = construire(situation, base_sur)

    def tete(sur: dict[str, Any]) -> tuple[str, float, dict[str, float]]:
        r = comparer(situation, surcharges=sur, tirages=tirages, graine=graine, series=False)["resultat"]["strategies"]
        moy = {k: v["indicateurs"]["valeur"]["moyenne"] for k, v in r.items()}
        ordre = sorted(moy, key=moy.get, reverse=True)
        return ordre[0], moy[ordre[0]] - moy[ordre[1]], moy

    lead, ecart0, moy0 = tete(base_sur)
    lignes = []
    for h in HYPOTHESES_FRAGILES:
        spec, v0 = PARAMETRES[h], m0.p[h]
        variantes = []
        for sens in (1 - facteur, 1 + facteur):
            v = min(spec.get("max", float("inf")), max(spec.get("min", -float("inf")), v0 * sens))
            if spec.get("entier"):
                v = round(v)
            if v == v0:
                continue
            t, e, moy = tete({**base_sur, h: v})
            # écart de la tête d'origine à la meilleure des autres, dans la variante (négatif : elle a perdu la tête)
            marge = moy[lead] - max(x for k, x in moy.items() if k != lead)
            variantes.append({"valeur": v, "tete": t, "marge_tete_origine": marge})
        if variantes:
            pire = min(variantes, key=lambda x: x["marge_tete_origine"])
            lignes.append({"id": h, "libelle": spec["libelle"], "valeur": v0, "variantes": variantes,
                           "marge_min": pire["marge_tete_origine"], "tete_change": any(x["tete"] != lead for x in variantes)})
    lignes.sort(key=lambda x: x["marge_min"])
    return {"resultat": {"tete": lead, "ecart": ecart0, "facteur": facteur, "hypotheses": lignes},
            "hypotheses": [f"Chaque hypothèse varie seule de ± {int(100 * facteur)} % (bornée), les autres restent fixées."],
            "limites": ["Une hypothèse à la fois : deux hypothèses fausses ensemble peuvent faire davantage.",
                        f"{tirages} futurs par variante : un écart de quelques points reste dans le bruit des tirages."],
            "avertissements": [], "graine": graine, "tirages": tirages}


PARAMETRES_BALAYABLES = [k for k, s in PARAMETRES.items() if "choix" not in s and k not in ("semaines",)]


def balayer(situation: dict[str, Any], param_x: str, valeurs_x: list[float], param_y: str,
            valeurs_y: list[float], surcharges: dict[str, Any] | None = None,
            strategies: list[str] | None = None, tirages: int = 300, graine: int = 2027,
            indicateur: str = "valeur", budget: int = 60000) -> dict[str, Any]:
    """Carte des régions : quelle stratégie a la meilleure moyenne de l'indicateur, selon deux paramètres.

    Chaque case réutilise la même graine (nombres aléatoires communs) : les différences entre cases
    viennent des paramètres, pas du hasard des tirages.
    """
    for nom in (param_x, param_y):
        if nom not in PARAMETRES_BALAYABLES:
            raise ErreurModele(f"paramètre non balayable : {nom}")
    if param_x == param_y:
        raise ErreurModele("deux paramètres différents sont nécessaires")
    if indicateur not in INDICATEURS or indicateur == "regret":
        raise ErreurModele("indicateur invalide")
    if not (1 <= len(valeurs_x) <= 9 and 1 <= len(valeurs_y) <= 9):
        raise ErreurModele("de 1 à 9 valeurs par axe")
    strategies = strategies or list(STRATEGIES)
    cases = len(valeurs_x) * len(valeurs_y)
    tirages = max(20, min(int(tirages), budget // max(1, cases * len(strategies))))
    sens = INDICATEURS[indicateur]["sens"]
    grille = []
    for vy in valeurs_y:
        ligne = []
        for vx in valeurs_x:
            sur = dict(surcharges or {})
            sur[param_x], sur[param_y] = vx, vy
            m = construire(situation, sur)
            sim = Simulateur(m)
            tir = tirer(m, tirages, graine)
            mat = np.stack([sim.executer(s, tir)[indicateur] for s in strategies])
            if sens == "min":
                mat = -mat
            moy = mat.mean(axis=1)
            i1 = int(np.argmax(moy))
            ordre = np.argsort(-moy)
            i2 = int(ordre[1]) if len(strategies) > 1 else i1
            d = mat[i1] - mat[i2]
            em = float(np.std(d, ddof=1) / math.sqrt(tirages)) if len(strategies) > 1 else 0.0
            signe = -1 if sens == "min" else 1
            ligne.append({
                "x": m.p[param_x], "y": m.p[param_y],
                "moyennes": {s: float(signe * moy[k]) for k, s in enumerate(strategies)},
                "p_meilleure": {s: float(np.mean(mat.argmax(axis=0) == k)) for k, s in enumerate(strategies)},
                "gagnante": strategies[i1], "seconde": strategies[i2],
                "ecart": float(np.mean(d)), "erreur": em,
                "distinct": bool(len(strategies) == 1 or np.mean(d) > 2 * em),
            })
        grille.append(ligne)
    return {
        "resultat": {"param_x": param_x, "param_y": param_y, "libelle_x": PARAMETRES[param_x]["libelle"],
                     "libelle_y": PARAMETRES[param_y]["libelle"], "valeurs_x": valeurs_x, "valeurs_y": valeurs_y,
                     "indicateur": indicateur, "strategies": strategies, "grille": grille},
        "hypotheses": ["Tous les autres paramètres restent à leur valeur courante.",
                       "La « gagnante » d'une case est la meilleure moyenne ; « indistincte » si l'écart avec la "
                       "seconde est inférieur à deux erreurs de Monte-Carlo."],
        "limites": ["Une carte à deux paramètres ignore les interactions avec tous les autres.",
                    "Peu de tirages par case : les frontières sont approximatives.", *LIMITES[:2]],
        "avertissements": [],
        "graine": graine,
        "tirages": tirages,
    }


# ---------------------------------------------------------------- cas limites

def cas_limites() -> dict[str, dict[str, Any]]:
    """Situations construites pour qu'une stratégie *devrait* gagner, si le modèle est cohérent.

    Elles servent de tests (tests/test_modelisation_allocation.py) et de démonstration : aucune stratégie
    n'est bonne en soi, chacune correspond à un type de situation.
    """
    def proj(i, **k):
        base = {"id": f"p{i}", "libelle": f"Projet {i}", "effort": 100, "valeur": 50, "incertitude": 0.0}
        base.update(k)
        return base

    def comp(i, **k):
        base = {"id": f"c{i}", "libelle": f"Compétence {i}", "niveau_initial": 0.2, "vitesse": 0.01,
                "demi_vie": 12, "entretien": 1.0, "valeur": 30}
        base.update(k)
        return base

    calme = {"p_imprevu": 0.0, "alea_energie": 0.0, "alea_apprentissage": 0.0, "incertitude_facteur": 0.0}
    return {
        "concentration": {
            "titre": "Projets « tout ou rien », dispersion coûteuse, pas d'imprévus",
            "explication": "Un projet n'a de valeur que livré et passer d'une activité à l'autre coûte cher : "
                           "mieux vaut en finir un avant de commencer le suivant.",
            "situation": {"projets": [proj(1, effort=155, valeur=80), proj(2, effort=155, valeur=80),
                                      proj(3, effort=155, valeur=80)], "competences": [],
                          "parametres": {**calme, "cout_fragmentation": 0.25, "remise_en_route": 3,
                                         "cout_replanification": 1.0}},
        },
        "uniforme": {
            "titre": "Compétences à entretenir, oubli rapide, aucune friction",
            "explication": "Des compétences à rendements décroissants qui s'oublient vite sans entretien, et "
                           "aucun coût de dispersion : entretenir tout, un peu, chaque semaine, est payant.",
            "situation": {"projets": [], "competences": [
                comp(i, niveau_initial=0.5, vitesse=0.03, demi_vie=3, entretien=2.0, cible=1.0) for i in range(1, 6)],
                "parametres": {**calme, "courbe": "decroissant", "cout_fragmentation": 0.0, "remise_en_route": 0,
                               "cout_replanification": 1.0}},
        },
        "dynamique": {
            "titre": "Échéances échelonnées et valeurs très inégales",
            "explication": "Des projets de valeurs très différentes avec des échéances proches : réévaluer "
                           "chaque semaine ce qui rapporte le plus par heure évite de s'enliser dans un projet "
                           "peu rentable ou de manquer une échéance.",
            "situation": {"projets": [proj(1, effort=60, valeur=10, echeance=52), proj(2, effort=60, valeur=120,
                                      echeance=20, penalite_retard=1.0),
                                      proj(3, effort=60, valeur=120, echeance=36, penalite_retard=1.0),
                                      proj(4, effort=250, valeur=40, echeance=30, penalite_retard=1.0)],
                          "competences": [],
                          "parametres": {**calme, "cout_fragmentation": 0.02, "remise_en_route": 0.2,
                                         "cout_replanification": 0.0}},
        },
        "alternance": {
            "titre": "Plusieurs compétences, dispersion coûteuse, oubli lent",
            "explication": "Plusieurs compétences à rendements décroissants (les premières heures rapportent "
                           "le plus) qui s'oublient lentement, mais travailler plusieurs choses la même semaine "
                           "coûte cher : des périodes dédiées, à tour de rôle, combinent les deux avantages.",
            "situation": {"projets": [], "competences": [
                comp(i, niveau_initial=0.1, vitesse=0.02, demi_vie=40, entretien=0.5, cible=1.0) for i in range(1, 5)],
                "parametres": {**calme, "courbe": "decroissant", "cout_fragmentation": 0.25, "remise_en_route": 1,
                               "cout_replanification": 1.5, "periode": 3}},
        },
        "marges": {
            "titre": "Imprévus fréquents et lourds, débordements épuisants",
            "explication": "Quand les imprévus sont fréquents et qu'un imprévu qui déborde sur le travail prévu "
                           "épuise, garder une réserve protège l'énergie, donc l'efficacité de toutes les heures.",
            "situation": {"projets": [proj(1, effort=120, valeur=60), proj(2, effort=120, valeur=60)],
                          "competences": [comp(1)],
                          "parametres": {"p_imprevu": 0.7, "heures_imprevu": 2.5, "stress": 0.6, "fatigue": 0.15,
                                         "alea_energie": 0.0, "incertitude_facteur": 0.0, "marge": 0.3,
                                         "cout_fragmentation": 0.05, "remise_en_route": 0.5,
                                         "cout_replanification": 0.5, "heures_semaine": 10}},
        },
    }


def verifier_cas_limites(tirages: int = 200, graine: int = 7) -> dict[str, Any]:
    sortie = {}
    for attendue, cas in cas_limites().items():
        r = comparer(cas["situation"], tirages=tirages, graine=graine, series=False)["resultat"]["strategies"]
        moy = {s: r[s]["indicateurs"]["valeur"]["moyenne"] for s in r}
        obtenue = max(moy, key=moy.get)
        sortie[attendue] = {"titre": cas["titre"], "explication": cas["explication"], "attendue": attendue,
                            "obtenue": obtenue, "moyennes": moy, "conforme": obtenue == attendue,
                            "situation": cas["situation"]}
    return sortie


def situation_defaut() -> dict[str, Any]:
    import json
    from decision_lab import config
    chemin = config.EXEMPLES / "parcours-temps" / "situation.json"
    return json.loads(chemin.read_text(encoding="utf-8"))


def fusion(situation: dict[str, Any], modifs: dict[str, Any] | None) -> dict[str, Any]:
    s = copy.deepcopy(situation)
    for k in ("competences", "projets"):
        if modifs and k in modifs:
            s[k] = modifs[k]
    return s

