"""Future Simulator : exploration Monte-Carlo de futurs possibles (Livraison 4).

Modèle (JSON) :
{
  "titre", "question", "fictif": true,
  "variables":  [{"id", "libelle", "distribution": {...§6}, "statut", "unite", "justification",
                  "alternative": {...} (facultatif : « et si cette hypothèse était fausse ? »)}],
  "evenements": [{"id", "libelle", "probabilite", "statut"}],          # variables 0/1
  "correlations": [{"a", "b", "rho"}],                                 # corrélations de rang visées
  "calculs":    [{"id", "libelle", "expression", "unite"}],           # dans l'ordre, peuvent se référencer
  "sortie": "id d'un calcul",
  "reussite": {"expression": "benefice > 0", "libelle": "..."},
  "temporel": {"pas": 12, "unite": "mois", "etats": [{"id", "libelle", "initial", "evolution"}],
               "variables_par_pas": ["id", ...]},                      # facultatif
  "evenement_rare": {"expression": "...", "libelle": "..."},           # facultatif
  "scenarios": [{"id", "libelle", "valeurs": {"var": nombre}}]         # facultatif
}

Chaque réponse rappelle que la dispersion des futurs mesure l'incertitude *dans* le modèle :
elle ne dit rien de la justesse des hypothèses elles-mêmes (voir `robustesse`).
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

import numpy as np

from decision_lab.simulation import expressions as ex
from decision_lab.simulation.distributions import Distribution, ErreurDistribution, uniformes_correlees
from decision_lab.simulation.allocation import resume, histogramme, spearman

ORDRE_STATUT = ["intuition", "hypothese", "incertain", "observation", "demontre", "fait"]
FRAGILES = {"intuition", "hypothese", "incertain"}
MAX_VARIABLES = 30
MAX_CALCULS = 40
MAX_PAS = 120

ENSEIGNEMENT = ("Dix mille futurs tirés d'hypothèses fragiles restent fragiles : la dispersion affichée mesure "
                "l'incertitude à l'intérieur du modèle, pas la justesse de ses hypothèses.")


class ErreurModele(ValueError):
    pass


@dataclass
class Compile:
    modele: dict[str, Any]
    entrees: list[dict[str, Any]]       # variables + événements, dans l'ordre
    lois: list[Distribution]
    rho: np.ndarray
    calculs: list[tuple[str, Any]]
    sortie: str
    reussite: Any | None
    rare: Any | None
    etats: list[tuple[str, Any, Any]]
    pas: int
    par_pas: set[str]


def compiler(modele: dict[str, Any]) -> Compile:
    variables = list(modele.get("variables") or [])
    evenements = list(modele.get("evenements") or [])
    if not variables and not evenements:
        raise ErreurModele("il faut au moins une variable")
    if len(variables) + len(evenements) > MAX_VARIABLES:
        raise ErreurModele(f"au plus {MAX_VARIABLES} variables et événements")
    entrees, lois = [], []
    for v in variables:
        try:
            lois.append(Distribution(v.get("distribution") or {}))
        except ErreurDistribution as e:
            raise ErreurModele(f"variable {v.get('id')} : {e}") from e
        entrees.append({**v, "genre": "variable"})
    for e in evenements:
        try:
            lois.append(Distribution({"type": "bernoulli", "p": e.get("probabilite")}))
        except ErreurDistribution as err:
            raise ErreurModele(f"événement {e.get('id')} : {err}") from err
        entrees.append({**e, "genre": "evenement", "distribution": {"type": "bernoulli", "p": e.get("probabilite")}})
    ids = [x.get("id") for x in entrees]
    for i in ids:
        if not isinstance(i, str) or not i.isidentifier() or i in ex.FONCTIONS or i == "t":
            raise ErreurModele(f"identifiant invalide : {i!r} (lettres, chiffres, _ ; pas de nom de fonction)")
    if len(set(ids)) != len(ids):
        raise ErreurModele("identifiants en double")
    k = len(entrees)
    rho = np.eye(k)
    pos = {i: n for n, i in enumerate(ids)}
    for c in modele.get("correlations") or []:
        a, b = c.get("a"), c.get("b")
        if a not in pos or b not in pos or a == b:
            raise ErreurModele(f"corrélation : variables inconnues ou identiques ({a}, {b})")
        r = float(c.get("rho", 0))
        if not -0.99 <= r <= 0.99:
            raise ErreurModele("corrélation entre -0,99 et 0,99")
        rho[pos[a], pos[b]] = rho[pos[b], pos[a]] = r
    tempo = modele.get("temporel") or {}
    etats_def = tempo.get("etats") or []
    pas = int(tempo.get("pas", 0)) if tempo else 0
    if pas < 0 or pas > MAX_PAS:
        raise ErreurModele(f"horizon temporel : au plus {MAX_PAS} pas")
    noms = set(ids) | {"t"} if pas else set(ids)
    etat_ids = [e.get("id") for e in etats_def]
    for e in etat_ids:
        if not isinstance(e, str) or not e.isidentifier() or e in noms:
            raise ErreurModele(f"état invalide : {e!r}")
    noms |= set(etat_ids)
    calculs = []
    if len(modele.get("calculs") or []) > MAX_CALCULS:
        raise ErreurModele(f"au plus {MAX_CALCULS} calculs")
    for c in modele.get("calculs") or []:
        cid = c.get("id")
        if not isinstance(cid, str) or not cid.isidentifier() or cid in noms:
            raise ErreurModele(f"calcul : identifiant invalide ou déjà utilisé ({cid!r})")
        try:
            calculs.append((cid, ex.analyser(c.get("expression", ""), noms)))
        except ex.ErreurExpression as e:
            raise ErreurModele(f"calcul {cid} : {e}") from e
        noms.add(cid)
    etats = []
    noms_fin = set(noms) | {f"min_{e}" for e in etat_ids} | {f"max_{e}" for e in etat_ids}
    for e in etats_def:
        try:
            etats.append((e["id"], ex.analyser(str(e.get("initial", "0")), set(ids)),
                          ex.analyser(e.get("evolution", e["id"]), noms)))
        except ex.ErreurExpression as err:
            raise ErreurModele(f"état {e['id']} : {err}") from err
    sortie = modele.get("sortie") or (calculs[-1][0] if calculs else ids[0])
    if sortie not in noms_fin:
        raise ErreurModele(f"sortie inconnue : {sortie}")

    def _expr(cle: str):
        d = modele.get(cle)
        if not d:
            return None
        try:
            return ex.analyser(d.get("expression", ""), noms_fin)
        except ex.ErreurExpression as err:
            raise ErreurModele(f"{cle} : {err}") from err

    par_pas = set(tempo.get("variables_par_pas") or [])
    if not par_pas <= set(ids):
        raise ErreurModele("variables_par_pas : identifiants inconnus")
    return Compile(modele, entrees, lois, rho, calculs, sortie, _expr("reussite"), _expr("evenement_rare"),
                   etats, pas, par_pas)


def _echantillonner(c: Compile, rng: np.random.Generator, n: int) -> tuple[dict[str, np.ndarray], bool]:
    u, corrigee = uniformes_correlees(rng, n, c.rho)
    return {e["id"]: c.lois[j].inverse(u[:, j]) for j, e in enumerate(c.entrees)}, corrigee


def evaluer(c: Compile, x: dict[str, np.ndarray], n: int, rng: np.random.Generator | None = None) -> dict[str, Any]:
    """Calcule les sorties pour des entrées données. En mode temporel, les variables « par pas » sont retirées
    à chaque pas (indépendamment d'un pas à l'autre)."""
    env: dict[str, Any] = dict(x)
    series: dict[str, np.ndarray] = {}
    if c.pas:
        for eid, init, _ in c.etats:
            env[eid] = ex.evaluer(init, env, n)
        hist = {eid: np.zeros((n, c.pas)) for eid, _, _ in c.etats}
        for t in range(c.pas):
            env["t"] = float(t + 1)
            if c.par_pas and rng is not None and t > 0:
                nouv, _ = _echantillonner(c, rng, n)
                for v in c.par_pas:
                    env[v] = nouv[v]
            for cid, a in c.calculs:
                env[cid] = ex.evaluer(a, env, n)
            nouveaux = {eid: ex.evaluer(evo, env, n) for eid, _, evo in c.etats}
            env.update(nouveaux)
            for eid in nouveaux:
                hist[eid][:, t] = nouveaux[eid]
        for eid, h in hist.items():
            env[f"min_{eid}"] = h.min(axis=1)
            env[f"max_{eid}"] = h.max(axis=1)
        series = hist
    else:
        for cid, a in c.calculs:
            env[cid] = ex.evaluer(a, env, n)
    y = np.asarray(env[c.sortie], float)
    if y.ndim == 0:
        y = np.full(n, float(y))
    ok = ex.evaluer(c.reussite, env, n).astype(bool) if c.reussite is not None else None
    rare = ex.evaluer(c.rare, env, n).astype(bool) if c.rare is not None else None
    return {"y": y, "ok": ok, "rare": rare, "series": series, "env": env}


def wilson(k: int, n: int, z: float = 1.96) -> tuple[float, float]:
    if n == 0:
        return 0.0, 1.0
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return max(0.0, c - h), min(1.0, c + h)


def _probabilite(ok: np.ndarray) -> dict[str, Any]:
    k, n = int(ok.sum()), len(ok)
    bas, haut = wilson(k, n)
    return {"p": k / n, "bas": bas, "haut": haut, "n": n, "k": k}


def _statut(e: dict[str, Any]) -> str | None:
    return e.get("statut") if e.get("statut") in ORDRE_STATUT else None


def simuler(modele: dict[str, Any], tirages: int = 10000, graine: int = 2027,
            condition: str | None = None, robustesse: bool = True,
            fausses: list[str] | None = None, bornes_classes: list[float] | None = None) -> dict[str, Any]:
    """bornes_classes : limites de classes imposées (pour superposer deux histogrammes sur les mêmes classes)."""
    c = compiler(modele)
    modifiees = []
    if fausses:
        ids = [e["id"] for e in c.entrees]
        inconnues = [i for i in fausses if i not in ids]
        if inconnues:
            raise ErreurModele("hypothèses inconnues : " + ", ".join(inconnues))
        signes = _signes(c, graine)
        lois = list(c.lois)
        for i in fausses:
            j = ids.index(i)
            lois[j], quoi = _loi_fausse(c, j, signes[i])
            modifiees.append({"id": i, "libelle": c.entrees[j].get("libelle", i), "modification": quoi})
        c = Compile(**{**c.__dict__, "lois": lois})
    n = int(tirages)
    if n < 100:
        raise ErreurModele("au moins 100 tirages")
    rng = np.random.default_rng(graine)
    x, corrigee = _echantillonner(c, rng, n)
    r = evaluer(c, x, n, rng)
    y, ok = r["y"], r["ok"]
    finis = np.isfinite(y)
    avert = []
    if corrigee:
        avert.append("Les corrélations demandées étaient incohérentes entre elles : elles ont été ajustées au plus proche.")
    if not finis.all():
        avert.append(f"{int((~finis).sum())} futurs donnent une valeur non définie (division par zéro, logarithme "
                     "d'un négatif…) : ils sont exclus des statistiques de la sortie.")
    yf = y[finis]
    if len(yf) < 10:
        raise ErreurModele("la sortie n'est définie dans presque aucun futur : vérifiez les expressions")
    if bornes_classes is not None:
        b = [float(v) for v in bornes_classes]
        if not (2 <= len(b) <= 201) or any(b2 <= b1 for b1, b2 in zip(b, b[1:])) or not all(np.isfinite(b)):
            raise ErreurModele("bornes_classes : 2 à 201 nombres finis strictement croissants")
        cnt, _ = np.histogram(yf, bins=b)
        histo = {"bornes": b, "effectifs": [int(v) for v in cnt],
                 "hors_bornes": int(np.sum((yf < b[0]) | (yf > b[-1])))}
    else:
        histo = histogramme(yf, 30)
    res: dict[str, Any] = {"sortie": {"id": c.sortie, **resume(yf), "histogramme": histo,
                                      "echantillon": [float(v) for v in yf[:2000]],
                                      "p1": float(np.quantile(yf, 0.01)), "p99": float(np.quantile(yf, 0.99)),
                                      "deficit_5": float(np.mean(np.sort(yf)[: max(1, len(yf) // 20)]))}}
    if ok is not None:
        res["reussite"] = {"libelle": (modele.get("reussite") or {}).get("libelle") or modele["reussite"]["expression"],
                           **_probabilite(ok)}
    # Sensibilité : corrélation de rang + tornade (médiane de la sortie quand l'entrée est dans son décile bas/haut)
    base = float(np.median(yf))
    sens = []
    for e in c.entrees:
        v = x[e["id"]][finis]
        if np.ptp(v) == 0:
            continue
        rho = spearman(v, yf)
        q10, q90 = np.quantile(v, [0.1, 0.9])
        bas = yf[v <= q10] if e["genre"] == "variable" else yf[v < 0.5]
        haut = yf[v >= q90] if e["genre"] == "variable" else yf[v > 0.5]
        d = {"id": e["id"], "libelle": e.get("libelle", e["id"]), "statut": _statut(e), "rho_spearman": rho,
             "mediane_si_bas": float(np.median(bas)) if len(bas) else base,
             "mediane_si_haut": float(np.median(haut)) if len(haut) else base, "genre": e["genre"]}
        if ok is not None:
            okf = ok[finis]
            t1, t2 = np.quantile(v, [1 / 3, 2 / 3]) if e["genre"] == "variable" else (0.5, 0.5)
            mb, mh = (v <= t1, v >= t2) if e["genre"] == "variable" else (v < 0.5, v > 0.5)
            d["p_reussite_si_bas"] = float(okf[mb].mean()) if mb.any() else None
            d["p_reussite_si_haut"] = float(okf[mh].mean()) if mh.any() else None
            d["mediane_si_reussite"] = float(np.median(v[okf])) if okf.any() else None
            d["mediane_si_echec"] = float(np.median(v[~okf])) if (~okf).any() else None
        sens.append(d)
    sens.sort(key=lambda d: -abs(d["mediane_si_haut"] - d["mediane_si_bas"]))
    res["sensibilite"] = sens
    res["mediane"] = base
    # Nuage : entrée la plus influente contre la sortie
    if sens:
        top = sens[0]["id"]
        idx = rng.choice(len(yf), size=min(400, len(yf)), replace=False)
        res["nuage"] = {"x": top, "points": [[float(x[top][finis][i]), float(yf[i])] for i in idx]}
    # Scénarios déterministes
    res["scenarios"] = _scenarios(c, sens, yf)
    # Probabilité conditionnelle demandée
    if condition:
        try:
            arbre = ex.analyser(condition, set(r["env"]))
        except ex.ErreurExpression as e:
            raise ErreurModele(f"condition : {e}") from e
        cond = ex.evaluer(arbre, r["env"], n).astype(bool)
        res["conditionnelle"] = {"condition": condition, "p_condition": _probabilite(cond)}
        if ok is not None and cond.any():
            res["conditionnelle"]["p_reussite_sachant"] = _probabilite(ok[cond])
            if (~cond).any():
                res["conditionnelle"]["p_reussite_sachant_non"] = _probabilite(ok[~cond])
    # Événement rare
    if r["rare"] is not None:
        res["evenement_rare"] = _rare(r["rare"], (modele.get("evenement_rare") or {}).get("libelle"))
        if res["evenement_rare"]["k"] < 10:
            avert.append("Événement rare observé moins de 10 fois : sa probabilité est très mal estimée "
                         "(voir l'intervalle et le nombre de tirages nécessaire).")
    # Série temporelle
    if r["series"]:
        res["temporel"] = {"unite": (modele.get("temporel") or {}).get("unite", "pas"), "etats": {
            eid: {f"p{int(q * 100):02d}": [float(v) for v in np.quantile(h, q, axis=0)] for q in (0.05, 0.25, 0.5, 0.75, 0.95)}
            for eid, h in r["series"].items()}}
    # Robustesse : et si une hypothèse était fausse ?
    if robustesse and ok is not None:
        res["robustesse"] = _robustesse(c, graine, n, ok, sens)
    fragile = min((e for e in c.entrees if _statut(e)), key=lambda e: ORDRE_STATUT.index(_statut(e)), default=None)
    hyp = [f"{e.get('libelle', e['id'])} : {_decrire(e['distribution'])}" + (f" ({e['statut']})" if e.get("statut") else "")
           for e in c.entrees]
    hyp += [f"SUPPOSÉE FAUSSE — {d['libelle']} : {d['modification']}." for d in modifiees]
    if modele.get("correlations"):
        hyp.append("Dépendances (corrélations de rang) : " + ", ".join(
            f"{k['a']}–{k['b']} {k['rho']:+.2f}" for k in modele["correlations"]))
    else:
        hyp.append("Toutes les variables sont supposées indépendantes.")
    return {
        "resultat": {**res, "enseignement": ENSEIGNEMENT, "hypotheses_fausses": modifiees},
        "hypotheses": hyp,
        "limites": [ENSEIGNEMENT,
                    "La forme des distributions (normale, PERT…) est elle-même une hypothèse ; les queues de "
                    "distribution sont les plus mal connues.",
                    "Une corrélation de rang par copule gaussienne ne représente pas les dépendances extrêmes "
                    "(tout casse en même temps).",
                    "Les scénarios optimiste et pessimiste « tout en même temps » sont bien plus rares que les "
                    "quantiles 10 % et 90 %."],
        "avertissements": avert,
        "graine": graine,
        "tirages": n,
        **({"maillon_faible": {"ref": fragile["id"], "libelle": fragile.get("libelle"), "statut": fragile["statut"]}}
           if fragile else {}),
    }


def _decrire(d: dict[str, Any]) -> str:
    t = d.get("type")
    p = ", ".join(f"{k} {v}" for k, v in d.items() if k != "type")
    return f"{t} ({p})"


def _scenarios(c: Compile, sens: list[dict[str, Any]], yf: np.ndarray) -> list[dict[str, Any]]:
    """Optimiste / intermédiaire / pessimiste : chaque entrée à son quantile 90 / 50 / 10 % dans le sens
    qui améliore / dégrade la sortie (sens donné par la corrélation de rang)."""
    signe = {d["id"]: (1 if d["rho_spearman"] >= 0 else -1) for d in sens}
    sortie = []
    defs = [("pessimiste", "Pessimiste (tout défavorable à la fois)", 0.1),
            ("intermediaire", "Intermédiaire (chaque entrée à sa médiane)", 0.5),
            ("optimiste", "Optimiste (tout favorable à la fois)", 0.9)]
    for sid, lib, q in defs:
        x = {}
        for j, e in enumerate(c.entrees):
            qq = q if signe.get(e["id"], 1) > 0 else 1 - q
            x[e["id"]] = np.array([c.lois[j].quantile(qq)])
        sortie.append(_un_scenario(c, sid, lib, x, yf))
    for s in c.modele.get("scenarios") or []:
        x = {e["id"]: np.array([c.lois[j].quantile(0.5)]) for j, e in enumerate(c.entrees)}
        for k, v in (s.get("valeurs") or {}).items():
            if k not in x:
                raise ErreurModele(f"scénario {s.get('id')} : variable inconnue {k}")
            x[k] = np.array([float(v)])
        sortie.append(_un_scenario(c, s.get("id"), s.get("libelle", s.get("id")), x, yf, perso=True))
    return sortie


def _un_scenario(c, sid, lib, x, yf, perso=False):
    r = evaluer(c, x, 1, None)
    v = float(r["y"][0])
    return {"id": sid, "libelle": lib, "valeur": v, "personnalise": perso,
            "reussite": bool(r["ok"][0]) if r["ok"] is not None else None,
            "part_des_futurs_inferieurs": float(np.mean(yf <= v)) if math.isfinite(v) else None}


def _rare(ev: np.ndarray, libelle: str | None) -> dict[str, Any]:
    pr = _probabilite(ev)
    p = pr["p"]
    # Tirages nécessaires pour une erreur relative de 10 % (à 1 écart-type) : n ≈ (1 − p) / (p · 0,01)
    besoin = int(math.ceil((1 - p) / (p * 0.01))) if p > 0 else None
    return {**pr, "libelle": libelle, "erreur_relative": (math.sqrt(p * (1 - p) / pr["n"]) / p) if p > 0 else None,
            "tirages_pour_10pct": besoin,
            "note": "Avec zéro occurrence, on sait seulement que p est probablement inférieure à 3/n (règle de trois)."
            if pr["k"] == 0 else None}


def _loi_fausse(c: Compile, j: int, signe: int) -> tuple[Any, str]:
    """Loi de l'entrée j « si l'hypothèse était fausse » : l'alternative fournie, sinon un décalage défavorable."""
    e = c.entrees[j]
    alt = e.get("alternative")
    if alt:
        try:
            return Distribution(alt), "alternative proposée : " + _decrire(alt)
        except ErreurDistribution as err:
            raise ErreurModele(f"alternative de {e['id']} : {err}") from err
    if e["genre"] == "evenement":
        pp = min(1.0, max(0.0, c.lois[j].p + (-0.1 if signe > 0 else 0.1)))
        return Distribution({"type": "bernoulli", "p": pp}), f"probabilité portée à {pp:.2f}"
    return (_Decalee(c.lois[j], -signe * math.sqrt(max(c.lois[j].variance(), 0))),
            "décalée d'un écart-type dans le sens défavorable")


def _signes(c: Compile, graine: int) -> dict[str, int]:
    """Sens de l'effet de chaque entrée sur la sortie (corrélation de rang sur un lot pilote)."""
    rng = np.random.default_rng(graine)
    x, _ = _echantillonner(c, rng, 2000)
    y = evaluer(c, x, 2000, rng)["y"]
    f = np.isfinite(y)
    return {e["id"]: (1 if spearman(x[e["id"]][f], y[f]) >= 0 else -1) for e in c.entrees}


class _Decalee:
    """Loi décalée d'une constante (hypothèse « fausse » d'un écart-type)."""

    def __init__(self, loi: Distribution, decalage: float):
        self.loi, self.decalage = loi, decalage

    def inverse(self, u: np.ndarray) -> np.ndarray:
        return self.loi.inverse(u) + self.decalage


def _robustesse(c: Compile, graine: int, n: int, ok: np.ndarray, sens: list[dict[str, Any]]) -> dict[str, Any]:
    """Pour chaque entrée fragile (ou munie d'une alternative) : P(réussite) si l'hypothèse était fausse.

    Sans alternative fournie, « fausse » signifie : la distribution est décalée d'un écart-type dans le sens
    défavorable (sens donné par la corrélation de rang avec la sortie).
    """
    signe = {d["id"]: (1 if d["rho_spearman"] >= 0 else -1) for d in sens}
    lignes = []
    m = min(n, 5000)
    # Référence recalculée sur le même nombre de futurs et la même graine (comparaison appariée)
    rng = np.random.default_rng(graine)
    x, _ = _echantillonner(c, rng, m)
    p0 = float(evaluer(c, x, m, rng)["ok"].mean())
    for j, e in enumerate(c.entrees):
        alt = e.get("alternative")
        if not alt and _statut(e) not in FRAGILES:
            continue
        loi, quoi = _loi_fausse(c, j, signe.get(e["id"], 1))
        # Même graine, mêmes uniformes : seule la loi de cette entrée change (aussi à chaque pas en mode temporel).
        c2 = Compile(**{**c.__dict__, "lois": [loi if k == j else L for k, L in enumerate(c.lois)]})
        rng = np.random.default_rng(graine)
        x, _ = _echantillonner(c2, rng, m)
        r = evaluer(c2, x, m, rng)
        p1 = float(r["ok"].mean())
        lignes.append({"id": e["id"], "libelle": e.get("libelle", e["id"]), "statut": _statut(e), "modification": quoi,
                       "p_reussite": p1, "ecart": p1 - p0, "bascule": (p0 >= 0.5) != (p1 >= 0.5)})
    lignes.sort(key=lambda d: d["ecart"])
    pire = lignes[0] if lignes else None
    return {"p_reference": p0, "hypotheses": lignes,
            "hypothese_critique": pire,
            "conclusion_robuste": not any(d["bascule"] for d in lignes),
            "lecture": ("Aucune hypothèse fragile ne fait basculer la conclusion (seuil 50 %)." if not any(
                d["bascule"] for d in lignes) else "Au moins une hypothèse fragile, si elle était fausse, ferait "
                "basculer la conclusion : c'est elle qu'il faut vérifier avant de décider.")}


def sobol(modele: dict[str, Any], base: int = 2048, graine: int = 2027) -> dict[str, Any]:
    """Indices de Sobol du premier ordre et totaux (estimateurs de Saltelli 2010 / Jansen).

    Valides pour des entrées indépendantes : les corrélations du modèle sont ignorées ici (averti).
    Coût : base × (k + 2) évaluations du modèle.
    """
    c = compiler(modele)
    if c.pas:
        raise ErreurModele("indices de Sobol non disponibles pour un modèle temporel")
    k = len(c.entrees)
    rng = np.random.default_rng(graine)
    A, B = rng.random((base, k)), rng.random((base, k))
    X = lambda U: {e["id"]: c.lois[j].inverse(np.clip(U[:, j], 1e-12, 1 - 1e-12)) for j, e in enumerate(c.entrees)}
    fA, fB = evaluer(c, X(A), base)["y"], evaluer(c, X(B), base)["y"]
    V = np.var(np.concatenate([fA, fB]), ddof=1)
    ind = []
    for j, e in enumerate(c.entrees):
        ABj = A.copy()
        ABj[:, j] = B[:, j]
        fABj = evaluer(c, X(ABj), base)["y"]
        s1 = float(np.mean(fB * (fABj - fA)) / V) if V > 0 else 0.0
        st = float(0.5 * np.mean((fA - fABj) ** 2) / V) if V > 0 else 0.0
        ind.append({"id": e["id"], "libelle": e.get("libelle", e["id"]), "premier_ordre": s1, "total": st})
    ind.sort(key=lambda d: -d["total"])
    avert = []
    if modele.get("correlations"):
        avert.append("Les corrélations du modèle sont ignorées : les indices de Sobol supposent des entrées indépendantes.")
    return {"resultat": {"indices": ind, "variance": float(V)},
            "hypotheses": ["Entrées indépendantes.", f"{base} tirages de base, {base * (k + 2)} évaluations."],
            "limites": ["Indices estimés : erreur de l'ordre de quelques centièmes avec ce nombre de tirages ; "
                        "un indice proche de 0 peut être légèrement négatif.",
                        "Premier ordre : part de la variance due à l'entrée seule ; total : y compris ses interactions.",
                        ENSEIGNEMENT],
            "avertissements": avert, "graine": graine, "tirages": base * (k + 2)}
