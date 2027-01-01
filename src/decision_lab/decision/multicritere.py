"""Méthodes multicritères : somme pondérée, surclassement, lexicographique,
seuils de satisfaction, Pareto, redondance, sensibilité des poids, tirages de
poids (acceptabilité stochastique) et vue « qu'est-ce qui devrait changer ? ».

Toutes les fonctions renvoient les options **dans l'ordre de saisie** : le
classement est une information (`rang`), jamais un ordre d'affichage.
"""

from __future__ import annotations

import math
from dataclasses import replace
from typing import Any

import numpy as np
from scipy import stats

from decision_lab import config
from decision_lab.decision.modele import OPERATEURS, Probleme

EPS = 1e-9


# ----------------------------------------------------------------------------- outils
def _rangs(scores: dict[int, float]) -> dict[int, int]:
    """Rang « olympique » (1 = meilleur, ex æquo partagés), à EPS près."""
    vals = sorted(scores.values(), reverse=True)
    return {i: 1 + sum(1 for v in vals if v > s + 1e-7) for i, s in scores.items()}


def bornes(p: Probleme, j: int) -> tuple[float, float]:
    """Bornes de normalisation du critère j : plage observée, intervalles d'incertitude compris."""
    vals = np.concatenate([p.ordre[:, j], p.bas[:, j], p.haut[:, j]])
    vals = vals[~np.isnan(vals)]
    c = p.criteres[j]
    if c.nature == "ordinal" and c.echelle:
        return 0.0, float(len(c.echelle) - 1)
    if vals.size == 0:
        return 0.0, 0.0
    return float(vals.min()), float(vals.max())


def normaliser(p: Probleme, valeurs: np.ndarray, j: int) -> np.ndarray:
    """Transforme des valeurs du critère j en utilité 0-1 (1 = meilleur), bornes fixes."""
    lo, hi = bornes(p, j)
    if hi - lo < EPS:
        return np.full_like(valeurs, 0.5, dtype=float)
    u = (valeurs - lo) / (hi - lo)
    return 1.0 - u if p.criteres[j].sens == "min" else u


def denormaliser(p: Probleme, u: float, j: int) -> float:
    lo, hi = bornes(p, j)
    if p.criteres[j].sens == "min":
        u = 1.0 - u
    return lo + u * (hi - lo)


def _oriente(p: Probleme, j: int) -> np.ndarray:
    """Valeurs du critère j orientées pour que « plus grand = mieux »."""
    v = p.ordre[:, j]
    return -v if p.criteres[j].sens == "min" else v.copy()


def criteres_numeriques(p: Probleme) -> list[int]:
    return p.indices(lambda c: c.numerique and c.poids > 0)


def criteres_ordonnables(p: Probleme) -> list[int]:
    return p.indices(lambda c: c.ordonnable)


def completes(p: Probleme, cols: list[int]) -> list[int]:
    return [i for i in range(len(p.options)) if not np.isnan(p.ordre[i, cols]).any()]


def _poids(p: Probleme, cols: list[int]) -> np.ndarray:
    w = np.array([p.criteres[j].poids for j in cols], dtype=float)
    s = w.sum()
    return w / s if s > 0 else np.full(len(cols), 1.0 / max(len(cols), 1))


def hypotheses_communes(p: Probleme) -> list[str]:
    h = []
    exclus_q = [c.libelle for c in p.criteres if c.nature == "qualitatif"]
    exclus_o = [c.libelle for c in p.criteres if c.nature == "ordinal" and not c.conversion_numerique]
    conv = [c.libelle for c in p.criteres if c.nature == "ordinal" and c.conversion_numerique]
    if exclus_q:
        h.append("Critères qualitatifs laissés hors des calculs, à discuter : " + ", ".join(exclus_q) + ".")
    if exclus_o:
        h.append("Critères ordinaux hors de la somme pondérée (aucune conversion numérique acceptée) ; "
                 "ils comptent dans Pareto, le surclassement et les règles lexicographiques : "
                 + ", ".join(exclus_o) + ".")
    if conv:
        h.append("Conversion numérique acceptée par l'utilisateur (niveaux supposés également espacés) : "
                 + ", ".join(conv) + ".")
    return h


# ----------------------------------------------------------------------------- somme pondérée
def matrice_utilites(p: Probleme, cols: list[int]) -> np.ndarray:
    return np.column_stack([normaliser(p, p.ordre[:, j], j) for j in cols]) if cols else np.zeros((len(p.options), 0))


def somme_ponderee(p: Probleme) -> dict[str, Any]:
    cols = criteres_numeriques(p)
    elim = p.eliminations()
    comp = completes(p, cols)
    if not cols:
        return {"disponible": False, "raison": "Aucun critère numérique pondéré."}
    w = _poids(p, cols)
    U = matrice_utilites(p, cols)
    scores = {i: float(U[i] @ w) for i in comp}
    admissibles = {i: s for i, s in scores.items() if i not in elim}
    rangs = _rangs(admissibles) if admissibles else {}
    non_discr = [p.criteres[j].libelle for j in cols if bornes(p, j)[1] - bornes(p, j)[0] < EPS]
    res = {
        "disponible": True,
        "criteres": [{"id": p.criteres[j].id, "libelle": p.criteres[j].libelle, "poids_normalise": float(w[k]),
                      "bornes": list(bornes(p, j))} for k, j in enumerate(cols)],
        "options": [{
            "id": p.options[i]["id"], "libelle": p.libelle_option(i),
            "score": scores.get(i), "rang": rangs.get(i),
            "eliminee": i in elim, "incomplete": i not in comp,
            "contributions": {p.criteres[j].id: float(U[i, k] * w[k]) for k, j in enumerate(cols)} if i in comp else None,
        } for i in range(len(p.options))],
        "hypotheses": [
            "Compensation totale : un mauvais résultat sur un critère peut être racheté par un bon résultat ailleurs.",
            "Normalisation linéaire 0-1 entre la pire et la meilleure valeur observée (intervalles d'incertitude compris) ; "
            "ajouter ou retirer une option peut donc changer les scores.",
            "Poids renormalisés pour sommer à 1 sur les critères numériques ; un poids mesure l'importance d'un écart "
            "de la pire à la meilleure valeur observée, pas l'importance du critère « en soi ».",
        ],
        "limites": ["Un écart de score faible entre deux options n'est pas une différence significative : "
                    "regarder la sensibilité et les tirages de poids avant de conclure."],
        "avertissements": [f"Critère sans écart entre options (ne départage rien) : {x}." for x in non_discr],
    }
    return res


def _leaders(scores: dict[int, float]) -> list[int]:
    if not scores:
        return []
    m = max(scores.values())
    return [i for i, s in scores.items() if s >= m - 1e-7]


# ----------------------------------------------------------------------------- sensibilité des poids
def sensibilite_poids(p: Probleme) -> dict[str, Any]:
    """Pour chaque critère : on fait varier son poids de 0 à 1, les autres gardant
    leurs proportions ; on repère les intervalles où la tête du classement ne change pas."""
    cols = criteres_numeriques(p)
    if not cols:
        return {"disponible": False, "raison": "Aucun critère numérique pondéré."}
    elim = p.eliminations()
    opts = [i for i in completes(p, cols) if i not in elim]
    if len(opts) < 2:
        return {"disponible": False, "raison": "Moins de deux options admissibles et complètes."}
    w = _poids(p, cols)
    U = matrice_utilites(p, cols)
    sortie = []
    for k, j in enumerate(cols):
        A, B = _droites(U, w, k, opts)
        segs = _segments_tete(A, B, opts)
        actuel = float(w[k])
        stable = next((s for s in segs if s["de"] - EPS <= actuel <= s["a"] + EPS), None)
        bascules = [{"poids": s["de"], "avant": segs[n - 1]["tete"], "apres": s["tete"]}
                    for n, s in enumerate(segs) if n > 0]
        sortie.append({
            "critere": p.criteres[j].id, "libelle": p.criteres[j].libelle, "poids_actuel": actuel,
            "segments": [{"de": s["de"], "a": s["a"], "tete": [p.options[i]["id"] for i in s["tete"]]} for s in segs],
            "intervalle_stable": [stable["de"], stable["a"]] if stable else None,
            "bascules": [{"poids": b["poids"], "avant": [p.options[i]["id"] for i in b["avant"]],
                          "apres": [p.options[i]["id"] for i in b["apres"]]} for b in bascules],
            "courbes": {p.options[i]["id"]: [float(B[i]), float(A[i] + B[i])] for i in opts},
        })
    return {
        "disponible": True, "criteres": sortie,
        "hypotheses": ["Un seul poids varie à la fois ; les autres gardent leurs proportions relatives.",
                       "Les évaluations sont prises à leur valeur centrale."],
        "limites": ["Ne montre pas les bascules dues à plusieurs poids changeant ensemble : voir les tirages de poids."],
    }


def _droites(U: np.ndarray, w: np.ndarray, k: int, opts: list[int]) -> tuple[dict[int, float], dict[int, float]]:
    """score_i(t) = A_i t + B_i quand le poids du critère k vaut t."""
    autres = np.delete(np.arange(len(w)), k)
    reste = w[autres].sum()
    wa = w[autres] / reste if reste > EPS else np.full(len(autres), 1.0 / max(len(autres), 1))
    A, B = {}, {}
    for i in opts:
        r = float(U[i, autres] @ wa) if len(autres) else 0.0
        A[i], B[i] = float(U[i, k]) - r, r
    return A, B


def _segments_tete(A: dict[int, float], B: dict[int, float], opts: list[int]) -> list[dict[str, Any]]:
    pts = {0.0, 1.0}
    for a in opts:
        for b in opts:
            if a < b and abs(A[a] - A[b]) > EPS:
                t = (B[b] - B[a]) / (A[a] - A[b])
                if 0 < t < 1:
                    pts.add(round(t, 12))
    pts = sorted(pts)
    segs: list[dict[str, Any]] = []
    for t0, t1 in zip(pts, pts[1:]):
        tm = (t0 + t1) / 2
        tete = _leaders({i: A[i] * tm + B[i] for i in opts})
        if segs and segs[-1]["tete"] == tete:
            segs[-1]["a"] = t1
        else:
            segs.append({"de": t0, "a": t1, "tete": tete})
    return segs


# ----------------------------------------------------------------------------- tirages de poids (SMAA)
def acceptabilite(p: Probleme, tirages: int = 5000, graine: int = 12345, mode: str = "autour",
                  concentration: float = 20.0, incertitude_evaluations: bool = True) -> dict[str, Any]:
    """Analyse d'acceptabilité stochastique : probabilité que chaque option occupe chaque rang
    quand les poids (et, si demandé, les évaluations) varient."""
    cols = criteres_numeriques(p)
    if not cols:
        return {"disponible": False, "raison": "Aucun critère numérique pondéré."}
    tirages = int(max(100, min(tirages, config.MAX_TIRAGES)))
    rng = np.random.default_rng(graine)
    comp = completes(p, cols)
    n = len(p.options)
    w0 = _poids(p, cols)
    alpha = np.ones(len(cols)) if mode == "libre" else np.maximum(w0 * concentration, 0.05)
    W = rng.dirichlet(alpha, size=tirages)  # T × m
    # Évaluations : triangulaires (min, valeur, max) quand un intervalle est renseigné.
    V = np.repeat(p.ordre[None, :, :], tirages, axis=0)  # T × n × mtot
    incertaines = 0
    if incertitude_evaluations:
        for i in range(n):
            for j in range(len(p.criteres)):
                lo, hi, c = p.bas[i, j], p.haut[i, j], p.ordre[i, j]
                if not (math.isnan(lo) or math.isnan(hi) or math.isnan(c)) and hi > lo:
                    c = min(max(c, lo), hi)
                    V[:, i, j] = rng.triangular(lo, c, hi, size=tirages)
                    incertaines += 1
    # Contraintes sur les valeurs tirées.
    admis = np.ones((tirages, n), dtype=bool)
    for j, c in enumerate(p.criteres):
        if c.contrainte and c.contrainte.get("operateur") in OPERATEURS:
            s = p.niveau(j, c.contrainte.get("seuil"))
            if s is not None:
                vals = V[:, :, j]
                ok = OPERATEURS[c.contrainte["operateur"]](vals, s) | np.isnan(vals)
                admis &= ok
    admis[:, [i for i in range(n) if i not in comp]] = False
    Uu = np.stack([normaliser(p, V[:, :, j], j) for j in cols], axis=2)  # T × n × m
    S = np.einsum("tnm,tm->tn", np.nan_to_num(Uu), W)
    S = np.where(admis, S, -np.inf)
    # Rang de chaque option par tirage (1 = meilleur) parmi les admissibles.
    ordre = np.argsort(-S, axis=1, kind="stable")
    rang = np.empty_like(ordre)
    rang[np.arange(tirages)[:, None], ordre] = np.arange(1, n + 1)[None, :]
    nb_rangs = n
    opts_sortie = []
    for i in range(n):
        ad = admis[:, i]
        probs = [float(np.mean(ad & (rang[:, i] == r))) for r in range(1, nb_rangs + 1)]
        premiers = ad & (rang[:, i] == 1)
        poids_central = W[premiers].mean(axis=0) if premiers.any() else None
        opts_sortie.append({
            "id": p.options[i]["id"], "libelle": p.libelle_option(i),
            "probabilite_rangs": probs, "probabilite_premier": probs[0],
            "probabilite_eliminee": float(1 - ad.mean()) if i in comp else None,
            "poids_centraux": {p.criteres[j].id: float(poids_central[k]) for k, j in enumerate(cols)}
            if poids_central is not None else None,
        })
    # Erreur de Monte-Carlo (écart-type binomial) sur la probabilité d'être premier.
    erreur = max(math.sqrt(o["probabilite_premier"] * (1 - o["probabilite_premier"]) / tirages) for o in opts_sortie)
    return {
        "disponible": True, "options": opts_sortie, "tirages": tirages, "graine": graine, "mode": mode,
        "erreur_monte_carlo": erreur,
        "hypotheses": [
            ("Poids tirés uniformément sur toutes les combinaisons possibles (aucune préférence supposée)."
             if mode == "libre" else
             f"Poids tirés autour des poids saisis (loi de Dirichlet, concentration {concentration:g}) : "
             "plus la concentration est grande, plus on fait confiance aux poids saisis."),
            (f"{incertaines} évaluation(s) tirée(s) dans leur intervalle (loi triangulaire min / valeur / max) ; "
             "les autres restent fixes." if incertitude_evaluations else "Évaluations fixes (valeurs centrales)."),
            "Contraintes éliminatoires vérifiées sur les valeurs tirées.",
        ],
        "limites": [f"Précision des probabilités : environ ± {2 * erreur:.3f} (deux écarts-types de Monte-Carlo).",
                    "La loi des tirages est elle-même un choix : changer de mode change les probabilités."],
    }


# ----------------------------------------------------------------------------- Pareto
def pareto(p: Probleme) -> dict[str, Any]:
    cols = criteres_ordonnables(p)
    comp = completes(p, cols)
    O = np.column_stack([_oriente(p, j) for j in cols]) if cols else np.zeros((len(p.options), 0))
    dominee_par: dict[int, list[int]] = {i: [] for i in comp}
    for a in comp:
        for b in comp:
            if a != b and np.all(O[b] >= O[a] - EPS) and np.any(O[b] > O[a] + EPS):
                dominee_par[a].append(b)
    return {
        "options": [{"id": p.options[i]["id"], "libelle": p.libelle_option(i),
                     "dominee_par": [p.options[b]["id"] for b in dominee_par.get(i, [])],
                     "efficace": i in comp and not dominee_par[i], "incomplete": i not in comp}
                    for i in range(len(p.options))],
        "criteres": [p.criteres[j].id for j in cols],
        "hypotheses": ["Dominance : au moins aussi bien sur chaque critère quantitatif ou ordinal, et strictement "
                       "mieux sur au moins un. Aucun poids n'intervient."],
        "limites": ["Les critères qualitatifs ne sont pas pris en compte : une option dominée ici peut rester "
                    "préférable pour une raison qualitative.",
                    "Les contraintes éliminatoires ne sont pas appliquées dans ce calcul."],
    }


# ----------------------------------------------------------------------------- surclassement (ELECTRE simplifié)
def surclassement(p: Probleme, seuil_concordance: float = 0.7, seuil_discordance: float = 0.3) -> dict[str, Any]:
    """Version simplifiée d'ELECTRE I : a surclasse b si une majorité pondérée de critères
    soutient « a au moins aussi bon que b » (concordance) et qu'aucun critère ne s'y oppose
    fortement (discordance : écart défavorable rapporté à l'étendue de l'échelle)."""
    cols = criteres_ordonnables(p)
    elim = p.eliminations()
    opts = [i for i in completes(p, cols) if i not in elim]
    if len(opts) < 2 or not cols:
        return {"disponible": False, "raison": "Moins de deux options admissibles et complètes."}
    w = _poids(p, cols)
    O = np.column_stack([_oriente(p, j) for j in cols])
    etendue = np.array([max(bornes(p, j)[1] - bornes(p, j)[0], EPS) for j in cols])
    C, D, S = {}, {}, {}
    for a in opts:
        for b in opts:
            if a == b:
                continue
            c = float(w[O[a] >= O[b] - EPS].sum())
            d = float(np.max(np.maximum(0.0, (O[b] - O[a]) / etendue)))
            C[(a, b)], D[(a, b)] = c, d
            S[(a, b)] = c >= seuil_concordance - EPS and d <= seuil_discordance + EPS
    non_surclassees = [a for a in opts if not any(S[(b, a)] for b in opts if b != a)]
    ids = lambda i: p.options[i]["id"]  # noqa: E731
    return {
        "disponible": True,
        "seuils": {"concordance": seuil_concordance, "discordance": seuil_discordance},
        "paires": [{"a": ids(a), "b": ids(b), "concordance": C[(a, b)], "discordance": D[(a, b)],
                    "surclasse": S[(a, b)]} for a in opts for b in opts if a != b],
        "non_surclassees": [ids(i) for i in non_surclassees],
        "options": [ids(i) for i in opts],
        "hypotheses": [
            "Non compensatoire : un très mauvais résultat sur un critère (discordance) bloque le surclassement, "
            "quel que soit le reste.",
            f"Seuils choisis : concordance ≥ {seuil_concordance:g}, discordance ≤ {seuil_discordance:g}. "
            "Ce sont des choix, pas des constantes : les modifier change la relation.",
            "Les poids servent ici de « voix » des critères ; les critères ordinaux comptent par leur ordre seul.",
        ],
        "limites": ["Plusieurs options peuvent rester non surclassées : la méthode ne force pas un classement complet.",
                    "Les options incomparables ne sont ni meilleures ni pires l'une que l'autre."],
    }


# ----------------------------------------------------------------------------- règles lexicographiques et seuils
def lexicographique(p: Probleme, tolerance: float = 0.05) -> dict[str, Any]:
    cols = criteres_ordonnables(p)
    elim = p.eliminations()
    restants = [i for i in completes(p, cols) if i not in elim]
    ordre_criteres = sorted(cols, key=lambda j: (p.criteres[j].priorite if p.criteres[j].priorite is not None else 10**6,
                                                 -p.criteres[j].poids, j))
    etapes = []
    for j in ordre_criteres:
        if len(restants) <= 1:
            break
        o = _oriente(p, j)
        lo, hi = bornes(p, j)
        marge = tolerance * (hi - lo)
        meilleur = max(o[i] for i in restants)
        gardes = [i for i in restants if o[i] >= meilleur - marge - EPS]
        etapes.append({"critere": p.criteres[j].id, "libelle": p.criteres[j].libelle,
                       "gardees": [p.options[i]["id"] for i in gardes],
                       "ecartees": [p.options[i]["id"] for i in restants if i not in gardes]})
        restants = gardes
    return {
        "retenues": [p.options[i]["id"] for i in restants], "etapes": etapes,
        "ordre_criteres": [p.criteres[j].id for j in ordre_criteres], "tolerance": tolerance,
        "hypotheses": ["Les critères sont examinés un par un, du plus prioritaire au moins prioritaire "
                       "(champ « priorité », sinon poids décroissant) ; aucun rattrapage possible.",
                       f"Deux options sont jugées équivalentes sur un critère si elles diffèrent de moins de "
                       f"{tolerance:.0%} de l'étendue de l'échelle."],
        "limites": ["Très sensible à l'ordre de priorité et à la tolérance."],
    }


def satisfaction(p: Probleme) -> dict[str, Any]:
    """Seuils d'aspiration (« assez bien ») : ce ne sont pas des contraintes, mais des niveaux suffisants."""
    avec = [j for j, c in enumerate(p.criteres) if c.aspiration is not None and c.ordonnable]
    if not avec:
        return {"disponible": False, "raison": "Aucun seuil d'aspiration défini."}
    res = []
    for i in range(len(p.options)):
        manques = []
        for j in avec:
            c = p.criteres[j]
            s = p.niveau(j, c.aspiration)
            v = p.ordre[i, j]
            if s is None or math.isnan(v):
                continue
            ok = v >= s - EPS if c.sens == "max" else v <= s + EPS
            if not ok:
                manques.append({"critere": c.id, "libelle": c.libelle, "aspiration": c.aspiration, "valeur": p.brut[i][j]})
        res.append({"id": p.options[i]["id"], "libelle": p.libelle_option(i), "satisfaisante": not manques, "manques": manques})
    return {"disponible": True, "options": res,
            "hypotheses": ["Une option est « satisfaisante » si elle atteint tous les seuils d'aspiration. "
                           "Chercher une option suffisante plutôt que la meilleure est un choix légitime."],
            "limites": ["Les seuils sont des préférences : ils ne sont pas éliminatoires."]}


# ----------------------------------------------------------------------------- redondance
def redondance(p: Probleme, seuil: float = 0.9) -> dict[str, Any]:
    cols = criteres_ordonnables(p)
    comp = completes(p, cols)
    n = len(comp)
    paires = []
    if n >= 3:
        for a in range(len(cols)):
            for b in range(a + 1, len(cols)):
                x, y = _oriente(p, cols[a])[comp], _oriente(p, cols[b])[comp]
                if np.ptp(x) < EPS or np.ptp(y) < EPS:
                    continue
                rho = float(stats.spearmanr(x, y).statistic)
                if abs(rho) >= seuil:
                    paires.append({"a": p.criteres[cols[a]].id, "b": p.criteres[cols[b]].id,
                                   "libelles": [p.criteres[cols[a]].libelle, p.criteres[cols[b]].libelle],
                                   "correlation": rho})
    avert = []
    if n < 3:
        avert.append("Moins de trois options complètes : la redondance ne peut pas être estimée.")
    elif n < 6:
        avert.append(f"Seulement {n} options : une corrélation forte peut apparaître par hasard. "
                     "À lire comme une question (« mesurent-ils la même chose ? »), pas comme une preuve.")
    return {"paires": paires, "seuil": seuil, "options_utilisees": n,
            "hypotheses": ["Corrélation des rangs (Spearman) des évaluations entre options, critères orientés "
                           "dans le sens « mieux »."],
            "limites": ["Deux critères corrélés sur ces options peuvent mesurer des choses différentes "
                        "(la corrélation dépend des options présentes). Si ce sont les mêmes, leur poids compte double."],
            "avertissements": avert}


# ----------------------------------------------------------------------------- qualitatifs
def qualitatifs(p: Probleme) -> list[dict[str, Any]]:
    return [{"critere": c.id, "libelle": c.libelle,
             "valeurs": {p.options[i]["id"]: p.brut[i][j] for i in range(len(p.options))}}
            for j, c in enumerate(p.criteres) if c.nature == "qualitatif" or (c.nature == "ordinal" and not c.conversion_numerique)]


# ----------------------------------------------------------------------------- qu'est-ce qui devrait changer ?
def ce_qui_devrait_changer(p: Probleme) -> dict[str, Any]:
    """Pour chaque option qui n'est pas en tête de la somme pondérée : les changements
    minimaux (un poids, ou une évaluation) qui la mettraient en tête (ex æquo compris),
    et les contraintes qui l'éliminent."""
    cols = criteres_numeriques(p)
    elim = p.eliminations()
    comp = completes(p, cols)
    par = pareto(p)
    dom = {o["id"]: o["dominee_par"] for o in par["options"]}
    w = _poids(p, cols) if cols else np.zeros(0)
    U = matrice_utilites(p, cols)
    admis = [i for i in comp if i not in elim]
    scores = {i: float(U[i] @ w) for i in comp} if cols else {}
    tete = _leaders({i: scores[i] for i in admis}) if cols else []
    sortie = []
    for b in range(len(p.options)):
        oid = p.options[b]["id"]
        e = {"id": oid, "libelle": p.libelle_option(b), "en_tete": b in tete,
             "contraintes": elim.get(b, []), "dominee_par": dom.get(oid, []),
             "poids": [], "evaluations": [], "atouts": [], "a_discuter": []}
        if b in comp and cols and b not in tete:
            rivaux = [i for i in admis if i != b]
            for k, j in enumerate(cols):
                lo_j, hi_j = bornes(p, j)
                if hi_j - lo_j < EPS:
                    continue  # critère sans écart : son poids ne peut que créer des ex æquo
                A, B = _droites(U, w, k, rivaux + [b])
                lo_t, hi_t = 0.0, 1.0
                for r in rivaux:  # A_b t + B_b >= A_r t + B_r
                    da, db = A[b] - A[r], B[r] - B[b]
                    if abs(da) < EPS:
                        if db > 1e-7:
                            lo_t, hi_t = 1.0, 0.0
                    elif da > 0:
                        lo_t = max(lo_t, db / da)
                    else:
                        hi_t = min(hi_t, db / da)
                if lo_t <= hi_t + 1e-12:
                    cible = min(max(float(w[k]), lo_t), hi_t)
                    e["poids"].append({"critere": p.criteres[j].id, "libelle": p.criteres[j].libelle,
                                       "poids_actuel": float(w[k]), "poids_necessaire": cible,
                                       "intervalle": [lo_t, hi_t], "ecart": cible - float(w[k])})
            for k, j in enumerate(cols):
                if w[k] < EPS or bornes(p, j)[1] - bornes(p, j)[0] < EPS:
                    continue
                besoin = _valeur_necessaire(p, b, j, rivaux, cols, w)
                lo, hi = bornes(p, j)
                meilleure = hi if p.criteres[j].sens == "max" else lo
                e["evaluations"].append({
                    "critere": p.criteres[j].id, "libelle": p.criteres[j].libelle, "unite": p.criteres[j].unite,
                    "valeur_actuelle": p.brut[b][j], "valeur_necessaire": besoin,
                    "atteignable": besoin is not None,
                    "hors_plage": besoin is not None and (besoin > meilleure + EPS if p.criteres[j].sens == "max"
                                                          else besoin < meilleure - EPS),
                })
            e["poids"].sort(key=lambda x: abs(x["ecart"]))
        if tete and b not in tete:
            ref = tete[0]
            for j in criteres_ordonnables(p):
                o = _oriente(p, j)
                if not (math.isnan(o[b]) or math.isnan(o[ref])) and o[b] > o[ref] + EPS:
                    e["atouts"].append({"critere": p.criteres[j].id, "libelle": p.criteres[j].libelle,
                                        "face_a": p.options[ref]["id"]})
        for j, c in enumerate(p.criteres):
            if c.nature == "qualitatif" and p.brut[b][j]:
                e["a_discuter"].append({"critere": c.id, "libelle": c.libelle, "valeur": p.brut[b][j]})
        sortie.append(e)
    return {
        "tete": [p.options[i]["id"] for i in tete], "options": sortie,
        "hypotheses": [
            "« En tête » = meilleur score pondéré parmi les options admissibles, ex æquo compris.",
            "Changement de poids : un seul critère change de poids, les autres gardent leurs proportions.",
            "Changement d'évaluation : une seule évaluation quantitative change, tout le reste fixé ; le recalcul inclut le déplacement éventuel des bornes de normalisation.",
        ],
        "limites": [
            "Sans « domaine » déclaré pour un critère, la recherche s'arrête à trois étendues au-delà de la meilleure valeur observée.",
            "Une valeur « hors plage » dépasse la meilleure valeur observée : elle est peut-être irréaliste.",
            "Une option dominée au sens de Pareto ne peut pas passer strictement devant celle qui la domine "
            "par un simple changement de poids.",
            "Les critères qualitatifs peuvent, à eux seuls, justifier un autre choix : ils sont listés à discuter.",
        ],
    }


def _valeur_necessaire(p: Probleme, b: int, j: int, rivaux: list[int], cols: list[int], w: np.ndarray) -> float | None:
    """Plus petite amélioration de l'évaluation (b, j) qui met b à égalité avec le meilleur rival,
    recalcul complet compris (la normalisation peut bouger). Recherche par dichotomie jusqu'à
    trois étendues au-delà de la meilleure valeur observée, sans sortir du domaine du critère
    (`domaine`) ; None si cela ne suffit pas."""
    if p.criteres[j].nature != "quantitatif":
        return None  # un niveau ordinal ne se « dépasse » pas continûment
    signe = 1.0 if p.criteres[j].sens == "max" else -1.0
    v0 = float(p.ordre[b, j])
    lo, hi = bornes(p, j)
    etendue = max(hi - lo, abs(v0), 1.0)

    def ecart(v: float) -> float:
        o = p.ordre.copy()
        o[b, j] = v
        q = replace(p, ordre=o)
        U = matrice_utilites(q, cols)
        return float(U[b] @ w) - max(float(U[i] @ w) for i in rivaux)

    if ecart(v0) >= -1e-9:
        return v0
    loin = (hi if signe > 0 else lo) + signe * 3 * etendue
    dom = p.criteres[j].domaine
    if dom:
        loin = min(loin, dom[1]) if signe > 0 else max(loin, dom[0])
    if ecart(loin) < -1e-9:
        return None
    a, z = v0, loin
    for _ in range(80):
        m = (a + z) / 2
        if ecart(m) >= -1e-12:
            z = m
        else:
            a = m
    return z


# ----------------------------------------------------------------------------- tout en un
def analyse(doc: dict[str, Any], tirages: int = 5000, graine: int = 12345, mode: str = "autour",
            seuil_concordance: float = 0.7, seuil_discordance: float = 0.3, tolerance: float = 0.05) -> dict[str, Any]:
    from decision_lab.decision.modele import lire_probleme

    p = lire_probleme(doc)
    sp = somme_ponderee(p)
    elim = p.eliminations()
    resultat = {
        "options": [{"id": o["id"], "libelle": o.get("libelle", o["id"]), "reversible": o.get("reversible")}
                    for o in p.options],
        "eliminations": {p.options[i]["id"]: v for i, v in elim.items()},
        "somme_ponderee": sp,
        "sensibilite": sensibilite_poids(p),
        "acceptabilite": acceptabilite(p, tirages=tirages, graine=graine, mode=mode),
        "pareto": pareto(p),
        "surclassement": surclassement(p, seuil_concordance, seuil_discordance),
        "lexicographique": lexicographique(p, tolerance),
        "satisfaction": satisfaction(p),
        "redondance": redondance(p),
        "a_discuter": qualitatifs(p),
        "ce_qui_devrait_changer": ce_qui_devrait_changer(p),
    }
    irrev = [o.get("libelle", o["id"]) for o in p.options if o.get("reversible") is False]
    hyp = hypotheses_communes(p)
    avert = list(p.avertissements) + sp.get("avertissements", [])
    if irrev:
        avert.append("Options difficilement réversibles : " + ", ".join(irrev)
                     + ". Une erreur coûtera plus cher ; la valeur d'une information supplémentaire est plus élevée.")
    return {
        "resultat": resultat,
        "hypotheses": hyp + [f"Contraintes éliminatoires appliquées avant tout classement ({len(elim)} option(s) éliminée(s))."],
        "limites": ["Les méthodes ne disent pas quoi choisir : elles montrent ce qu'impliquent vos poids, "
                    "vos évaluations et vos contraintes. Quand elles divergent, c'est une information."],
        "avertissements": avert,
        "graine": graine,
        "tirages": resultat["acceptabilite"].get("tirages"),
        "maillon_faible": p.maillon_faible(criteres_ordonnables(p)),
    }
