"""API du Decision Studio : analyses multicritères, comparaisons par paires,
décisions sous incertitude, valeur de l'information, arbres, coût-bénéfice.

La persistance des décisions passe par l'API générique `/api/documents/decision`.
"""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Body, HTTPException

from decision_lab import config
from decision_lab.calcul import calcul_lourd, plafonner_tirages
from decision_lab.decision import ahp as m_ahp
from decision_lab.decision import arbre as m_arbre
from decision_lab.decision import cout_benefice as m_cb
from decision_lab.decision import incertitude as m_inc
from decision_lab.decision import multicritere as m_mc

routeur = APIRouter(prefix="/api/decision", tags=["décision"])


MAX_ELEMENTS_AHP = 15  # Saaty conseille 7 ± 2 éléments ; au-delà, les jugements par paires ne sont plus défendables
MAX_PROFONDEUR_ARBRE = 50
MAX_NOEUDS_ARBRE = 5000


def _appel(f, *a, **k) -> dict[str, Any]:
    """Erreurs de données → 422, comme les validations de FastAPI et des autres API."""
    try:
        return f(*a, **k)
    except (ValueError, KeyError, TypeError, IndexError, AttributeError, RecursionError) as e:
        raise HTTPException(422, f"Données de décision invalides : {e}") from e


def _verifier_arbre(racine: Any) -> None:
    """Parcours itératif (sans récursion) : borne la profondeur et le nombre de nœuds."""
    pile, vus = [(racine, 1)], 0
    while pile:
        n, prof = pile.pop()
        vus += 1
        if vus > MAX_NOEUDS_ARBRE:
            raise HTTPException(422, f"Arbre trop grand : au plus {MAX_NOEUDS_ARBRE} nœuds.")
        if prof > MAX_PROFONDEUR_ARBRE:
            raise HTTPException(422, f"Arbre trop profond : au plus {MAX_PROFONDEUR_ARBRE} niveaux.")
        if isinstance(n, dict):
            for e in n.get("enfants") or []:
                if isinstance(e, dict):
                    pile.append((e.get("noeud"), prof + 1))


@routeur.post("/analyse")
@calcul_lourd
def analyse(corps: dict[str, Any] = Body(...)) -> dict[str, Any]:
    """Corps : {"decision": {...document decision...}, "parametres": {"tirages", "graine", "mode",
    "seuil_concordance", "seuil_discordance", "tolerance"}} ou directement le document."""
    doc = corps.get("decision", corps)
    par = corps.get("parametres", {}) if "decision" in corps else {}
    autorises = {"tirages", "graine", "mode", "seuil_concordance", "seuil_discordance", "tolerance"}
    par = {k: v for k, v in par.items() if k in autorises}
    if "tirages" in par:
        par["tirages"] = plafonner_tirages(par["tirages"], defaut=5000, minimum=100)
    return _appel(m_mc.analyse, doc, **par)


@routeur.post("/ahp")
@calcul_lourd
def ahp(corps: dict[str, Any] = Body(...)) -> dict[str, Any]:
    """{"matrice": [[...]]} ou {"elements": [ids], "jugements": [{"a", "b", "valeur"}]}."""
    taille = len(corps["matrice"]) if isinstance(corps.get("matrice"), list) else len(corps.get("elements") or [])
    if taille > MAX_ELEMENTS_AHP:
        raise HTTPException(422, f"Trop d'éléments à comparer par paires ({taille}) : au plus {MAX_ELEMENTS_AHP}. "
                                 "Au-delà, regroupez les critères en familles.")
    def calc():
        if "matrice" in corps:
            M = corps["matrice"]
        else:
            M = m_ahp.matrice_depuis_jugements(corps["elements"], corps.get("jugements", []))
        r = m_ahp.ahp(M)
        if "elements" in corps:
            r["resultat"]["elements"] = corps["elements"]
        return r
    return _appel(calc)


@routeur.post("/incertitude")
def incertitude(corps: dict[str, Any] = Body(...)) -> dict[str, Any]:
    return _appel(lambda: m_inc.criteres_classiques(corps, alpha=float(corps.get("alpha", 0.5))))


@routeur.post("/information")
@calcul_lourd
def information(corps: dict[str, Any] = Body(...)) -> dict[str, Any]:
    return _appel(m_inc.information, corps)


@routeur.post("/attente")
@calcul_lourd
def attente(corps: dict[str, Any] = Body(...)) -> dict[str, Any]:
    return _appel(m_inc.valeur_attente, corps)


@routeur.post("/arbre")
def arbre(corps: dict[str, Any] = Body(...)) -> dict[str, Any]:
    _verifier_arbre(corps.get("racine", corps))
    return _appel(m_arbre.evaluer, corps)


@routeur.post("/cout-benefice")
def cout_benefice(corps: dict[str, Any] = Body(...)) -> dict[str, Any]:
    return _appel(m_cb.analyser, corps)


def _exemples() -> dict[str, Any]:
    trouves = {}
    for f in sorted(config.EXEMPLES.glob("**/decision*.json")):
        nom = str(f.relative_to(config.EXEMPLES).with_suffix("")).replace("/", "--")
        trouves[nom] = f
    return trouves


@routeur.get("/exemples")
def exemples() -> list[dict[str, Any]]:
    sortie = []
    for nom, f in _exemples().items():
        try:
            d = json.loads(f.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        sortie.append({"nom": nom, "titre": d.get("titre") or d.get("question", nom), "question": d.get("question")})
    return sortie


@routeur.get("/exemples/{nom}")
def exemple(nom: str) -> dict[str, Any]:
    f = _exemples().get(nom)
    if not f:
        raise HTTPException(404, "exemple introuvable")
    return json.loads(f.read_text(encoding="utf-8"))


# ----------------------------------------------------------------------------- expériences 4, 8, 9
from decision_lab.decision import experiences as m_exp  # noqa: E402

_EXPERIENCES = {
    "cooperation": m_exp.tournoi,
    "arret-optimal": m_exp.arret_optimal,
    "echantillon": m_exp.valeur_echantillon,
    "congestion": m_exp.congestion,
    "communs": m_exp.communs,
}


@routeur.get("/experiences")
def experiences() -> dict[str, Any]:
    return {"calculs": sorted(_EXPERIENCES), "strategies_dilemme": m_exp.STRATEGIES_DPI}


@routeur.post("/experiences/{nom}")
@calcul_lourd
def experience(nom: str, corps: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    f = _EXPERIENCES.get(nom)
    if not f:
        raise HTTPException(404, "expérience inconnue")
    return _appel(f, corps)
