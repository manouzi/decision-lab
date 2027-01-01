"""Parcours intégré de la Livraison 1 : « le temps d'Inès » (allocation du temps)."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Body, HTTPException

from decision_lab import config
from decision_lab.calcul import calcul_lourd
from decision_lab.simulation import allocation as al

routeur = APIRouter(prefix="/api/parcours", tags=["parcours"])

MAX_TIRAGES_PARCOURS = min(config.MAX_TIRAGES, 20000)
DOSSIER = config.EXEMPLES / "parcours-temps"

# Correspondance critères de la matrice (decision.json) ↔ indicateurs du moteur.
CRITERES = {
    "valeur": ("valeur", "p50"),
    "projets_livres": ("projets_livres", "moyenne"),
    "competences": ("competences", "p50"),
    "energie": ("energie", "p50"),
    "epuisement": ("epuisement", "moyenne"),
    "regret": ("regret", "moyenne"),
    "valeur_p10": ("valeur", "p10"),
}


def _lire(nom: str) -> dict[str, Any] | None:
    chemin = DOSSIER / nom
    if not chemin.exists():
        return None
    return json.loads(chemin.read_text(encoding="utf-8"))


def _verifier(corps: Any) -> dict[str, Any]:
    """Entrées mal typées → 422 explicite (jamais 500)."""
    if not isinstance(corps, dict):
        raise HTTPException(422, "corps : objet JSON attendu")
    for cle in ("surcharges", "situation"):
        if corps.get(cle) is not None and not isinstance(corps[cle], dict):
            raise HTTPException(422, f"{cle} : objet attendu")
    for cle in ("competences", "projets", "strategies", "valeurs_x", "valeurs_y"):
        if cle in corps and not isinstance(corps[cle], list):
            raise HTTPException(422, f"{cle} : liste attendue")
    op = corps.get("objectif_projets")
    if op is not None and (isinstance(op, bool) or not isinstance(op, int) or op < 0):
        raise HTTPException(422, "objectif_projets : entier positif attendu")
    return corps


def _situation(corps: dict[str, Any]) -> dict[str, Any]:
    base = corps.get("situation") or al.situation_defaut()
    return al.fusion(base, {k: corps[k] for k in ("competences", "projets") if k in corps})


def _tirages(n: Any, defaut: int) -> int:
    try:
        n = int(n if n is not None else defaut)
    except (TypeError, ValueError) as e:
        raise HTTPException(422, "tirages : entier attendu") from e
    return max(10, min(n, MAX_TIRAGES_PARCOURS))


def _graine(g: Any) -> int:
    try:
        return int(g if g is not None else 2027) % (2**32)
    except (TypeError, ValueError) as e:
        raise HTTPException(422, "graine : entier attendu") from e


def _executer(f, *args, **kwargs):
    # La borne de concurrence est posée par @calcul_lourd sur les routes (ADR 304).
    try:
        return f(*args, **kwargs)
    except al.ErreurModele as e:
        raise HTTPException(422, str(e)) from e


@routeur.get("/temps")
def temps() -> dict[str, Any]:
    """Tout ce qu'il faut pour afficher le parcours : situation, carte, matrice, paramètres modifiables."""
    return {
        "situation": al.situation_defaut(),
        "carte": _lire("carte.json"),
        "decision": _lire("decision.json"),
        "strategies": al.STRATEGIES,
        "parametres": al.PARAMETRES,
        "parametres_balayables": al.PARAMETRES_BALAYABLES,
        "indicateurs": al.INDICATEURS,
        "criteres_indicateurs": {k: {"indicateur": v[0], "statistique": v[1]} for k, v in CRITERES.items()},
        "limites": al.LIMITES,
        "situations": al.SITUATIONS,
        "max_tirages": MAX_TIRAGES_PARCOURS,
    }


@routeur.post("/temps/simuler")
@calcul_lourd
def simuler(corps: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    """Corps : {surcharges?, competences?, projets?, situation?, strategies?, tirages?, graine?, objectif_projets?}."""
    return _simuler(corps)


def _simuler(corps: dict[str, Any]) -> dict[str, Any]:
    _verifier(corps)
    return _executer(al.comparer, _situation(corps), surcharges=corps.get("surcharges"),
                     strategies=corps.get("strategies"), tirages=_tirages(corps.get("tirages"), 2000),
                     graine=_graine(corps.get("graine")), objectif_projets=corps.get("objectif_projets"))


@routeur.post("/temps/balayage")
@calcul_lourd
def balayage(corps: dict[str, Any] = Body(...)) -> dict[str, Any]:
    """Carte des régions où le classement des stratégies change.

    Corps : {param_x, valeurs_x, param_y, valeurs_y, surcharges?, strategies?, tirages?, graine?, indicateur?}.
    """
    _verifier(corps)
    for cle in ("param_x", "valeurs_x", "param_y", "valeurs_y"):
        if cle not in corps:
            raise HTTPException(422, f"{cle} manquant")
    return _executer(al.balayer, _situation(corps), corps["param_x"], list(corps["valeurs_x"]),
                     corps["param_y"], list(corps["valeurs_y"]), surcharges=corps.get("surcharges"),
                     strategies=corps.get("strategies"), tirages=_tirages(corps.get("tirages"), 300),
                     graine=_graine(corps.get("graine")), indicateur=corps.get("indicateur", "valeur"),
                     budget=min(config.MAX_TIRAGES, 60000))


@routeur.post("/temps/situations")
@calcul_lourd
def situations(corps: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    """Qui mène dans chaque situation nommée d'Inès ? Corps : {surcharges? (réglages de valeur), tirages?, graine?}."""
    _verifier(corps)
    return _executer(al.conditions, _situation(corps), surcharges=corps.get("surcharges"),
                     tirages=_tirages(corps.get("tirages"), 800), graine=_graine(corps.get("graine")))


@routeur.post("/temps/dependance")
@calcul_lourd
def dependance(corps: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    """De quelle hypothèse le rang de tête dépend-il surtout ? Corps : {surcharges?, tirages?, graine?}."""
    _verifier(corps)
    return _executer(al.dependance, _situation(corps), surcharges=corps.get("surcharges"),
                     tirages=min(_tirages(corps.get("tirages"), 600), 2000), graine=_graine(corps.get("graine")))


@routeur.get("/temps/cas-limites")
@calcul_lourd
def cas_limites() -> dict[str, Any]:
    """Cinq situations construites pour que chaque stratégie gagne : le modèle les reproduit-il ?"""
    res = _executer(al.verifier_cas_limites, tirages=200, graine=7)
    return {
        "resultat": res,
        "hypotheses": ["Chaque situation est construite à la main pour favoriser une stratégie."],
        "limites": ["Ces cas vérifient la cohérence interne du modèle, pas son réalisme."],
        "avertissements": [] if all(v["conforme"] for v in res.values()) else
        ["Au moins un cas limite n'est pas reproduit : le modèle a un défaut ou un biais."],
        "graine": 7, "tirages": 200,
    }


@routeur.post("/temps/evaluations")
@calcul_lourd
def evaluations(corps: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    """Évaluations de la matrice de décision (contrat §5) calculées par la simulation.

    valeur = statistique du critère (médiane le plus souvent), min/max = p10/p90.
    """
    r = _simuler(corps)
    ev: dict[str, dict[str, Any]] = {}
    for s, d in r["resultat"]["strategies"].items():
        ev[s] = {}
        for crit, (ind, stat) in CRITERES.items():
            q = d["indicateurs"][ind]
            bas, haut = (q[stat], q[stat]) if stat == "p10" else (q["p10"], q["p90"])
            ev[s][crit] = {"valeur": round(q[stat], 2), "min": round(bas, 2), "max": round(haut, 2),
                           "statut": "hypothese",
                           "note": f"Simulation : {stat} sur {r['tirages']} futurs, graine {r['graine']}."}
    return {**r, "resultat": {"evaluations": ev, "criteres": {k: v[0] for k, v in CRITERES.items()}}}
