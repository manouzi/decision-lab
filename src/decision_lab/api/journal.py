"""API du journal des décisions (mandat §10). Tout reste local."""

from __future__ import annotations

import datetime as dt
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from decision_lab import config
from decision_lab.journal import Diagnostic, Entree
from decision_lab.journal.calibration import analyse
from decision_lab.journal import exercices as ex
from decision_lab.journal.diagnostic import diagnostiquer, questions
from decision_lab.stockage import entrepot, verifier_nom

routeur = APIRouter(prefix="/api/journal", tags=["journal"])
GENRE = "journal"


def _lire(id: str) -> dict[str, Any]:
    verifier_nom(GENRE, id)
    doc = entrepot().lire(GENRE, id)
    if not doc:
        raise HTTPException(404, "entrée de journal introuvable")
    return doc


def _modele(contenu: dict[str, Any]) -> Entree:
    try:
        return Entree.model_validate(contenu)
    except ValidationError as e:
        raise HTTPException(422, e.errors(include_url=False, include_context=False)) from e


def _verifier_dossier(entree: Entree) -> None:
    if entree.dossier and not entrepot().lire("dossier", entree.dossier):
        raise HTTPException(404, "dossier introuvable")


def _rattacher(id: str, dossier: str | None) -> None:
    """Ajoute l'entrée aux liens du dossier (les deux sens restent cohérents)."""
    if not dossier:
        return
    d = entrepot().lire("dossier", dossier)
    if d:
        liens = dict(d["contenu"].get("liens") or {})
        journal = list(liens.get("journal") or [])
        if id not in journal:
            liens["journal"] = journal + [id]
            entrepot().ecrire("dossier", {**d["contenu"], "liens": liens}, id=dossier)


def comparaison(contenu: dict[str, Any]) -> dict[str, Any]:
    """Prévision et réalité côte à côte, pour une entrée."""
    lignes, resolues = [], []
    for p in contenu.get("previsions", []):
        issue = p.get("issue")
        ligne = {**p, "ecart_brier": None}
        if issue is not None:
            o = 1 if issue else 0
            ligne["ecart_brier"] = (p["probabilite"] - o) ** 2
            resolues.append((p["probabilite"], o))
        lignes.append(ligne)
    return {
        "previsions": lignes,
        "resolues": len(resolues),
        "brier_entree": sum((f - o) ** 2 for f, o in resolues) / len(resolues) if resolues else None,
        "avertissement": "Sur une seule décision, quelques prévisions ne mesurent pas la calibration : "
                         "c'est l'accumulation d'entrées qui devient instructive.",
    }


def _vue(doc: dict[str, Any]) -> dict[str, Any]:
    c = doc["contenu"]
    today = dt.date.today().isoformat()
    etat = "resolue" if c.get("resultat") else (
        "a_reevaluer" if c.get("date_reevaluation") and c["date_reevaluation"] <= today else "en_cours")
    return {**doc, "etat": etat, "comparaison": comparaison(c)}


@routeur.get("")
def lister(dossier: str | None = None) -> list[dict[str, Any]]:
    """Entrées du journal, par date de décision décroissante."""
    docs = entrepot().chercher("dossier", dossier, [GENRE]) if dossier else entrepot().lister(GENRE)
    vues = [_vue(d) for d in docs]
    return sorted(vues, key=lambda v: (v["contenu"].get("date", ""), v["modifie"]), reverse=True)


@routeur.get("/a-reevaluer")
def a_reevaluer(jours: int = Query(14, ge=0, le=365)) -> list[dict[str, Any]]:
    """Entrées non résolues dont la réévaluation est due, ou le sera dans `jours` jours."""
    limite = (dt.date.today() + dt.timedelta(days=jours)).isoformat()
    today = dt.date.today().isoformat()
    sortie = []
    for d in entrepot().lister(GENRE):
        c = d["contenu"]
        r = c.get("date_reevaluation")
        if r and not c.get("resultat") and r <= limite:
            sortie.append({"id": d["id"], "titre": c.get("titre"), "date_reevaluation": r,
                           "en_retard": r < today, "dossier": c.get("dossier"), "fictif": bool(c.get("fictif"))})
    return sorted(sortie, key=lambda x: x["date_reevaluation"])


@routeur.get("/diagnostic/questions")
def diagnostic_questions() -> dict[str, Any]:
    return questions()


class Reponses(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reponses: dict[str, str] = Field(default_factory=dict)


@routeur.post("/diagnostic")
def diagnostic(r: Reponses) -> dict[str, Any]:
    """Applique les règles explicites aux réponses (sans rien enregistrer)."""
    try:
        return diagnostiquer(r.reponses)
    except ValueError as e:
        raise HTTPException(422, str(e)) from e


@routeur.get("/calibration")
def calibration(dossier: str | None = None, inclure_fictifs: bool = True) -> dict[str, Any]:
    """Score de Brier, décomposition de Murphy, courbe de calibration (au-delà d'un minimum)."""
    docs = entrepot().chercher("dossier", dossier, [GENRE]) if dossier else entrepot().lister(GENRE)
    paires, fictives = [], 0
    for d in docs:
        c = d["contenu"]
        if c.get("fictif") and not inclure_fictifs:
            continue
        for p in c.get("previsions", []):
            if p.get("issue") is not None:
                paires.append((float(p["probabilite"]), 1 if p["issue"] else 0))
                fictives += bool(c.get("fictif"))
    env = analyse(paires, config.CALIBRATION_MIN)
    if fictives:
        env["avertissements"].append(
            f"{fictives} prévision(s) sur {len(paires)} proviennent d'exemples fictifs "
            "(désactivez-les pour ne mesurer que les vôtres).")
    env["resultat"]["issues_des_exemples_fictifs"] = fictives
    return env


# ------------------------------------------------------------------ exercices de calibration
# Scores toujours séparés de ceux des décisions réelles (genre « exercice », routes distinctes).
def _series() -> list[dict[str, Any]]:
    return entrepot().lister(ex.GENRE)


@routeur.get("/exercices/questions")
def exercices_questions(n: int = Query(10, ge=1, le=ex.MAX_QUESTIONS_SERIE),
                        type: str = Query("tous", pattern="^(tous|binaire|intervalle)$"),
                        graine: int | None = Query(None, ge=0, le=2**32 - 1)) -> dict[str, Any]:
    """Questions sans leur réponse, celles qui n'ont pas encore été vues d'abord."""
    vues = {r["question"] for s in _series() for r in s["contenu"].get("reponses", [])}
    qs = ex.tirer(n, type, vues, graine)
    return {"questions": qs, "niveau_intervalle": ex.NIVEAU_INTERVALLE,
            "nouvelles_restantes": sum(1 for q in ex.banque().values()
                                       if q["id"] not in vues and type in ("tous", q["type"]))}


@routeur.post("/exercices", status_code=201)
def exercices_corriger(serie: ex.Serie) -> dict[str, Any]:
    """Corrige une série, la conserve, et renvoie la correction détaillée avec les sources."""
    stockees, corrections = zip(*(ex.corriger(r) for r in serie.reponses))
    doc = entrepot().ecrire(ex.GENRE, {"date": dt.datetime.now().isoformat(timespec="seconds"),
                                       "type_serie": serie.type_serie, "reponses": list(stockees),
                                       "fictif": False})
    return {"id": doc["id"], "corrections": list(corrections), "resume": ex.resume_serie(list(corrections))}


@routeur.get("/exercices/bilan")
def exercices_bilan() -> dict[str, Any]:
    return ex.bilan(_series(), config.CALIBRATION_MIN)


@routeur.delete("/exercices")
def exercices_effacer(confirmer: bool = False) -> dict[str, Any]:
    """Efface toutes les séries d'exercices (archivées dans l'historique). Exige confirmer=true."""
    if not confirmer:
        raise HTTPException(400, "ajoutez confirmer=true pour effacer vos séries d'exercices")
    series = _series()
    for s in series:
        entrepot().supprimer(ex.GENRE, s["id"])
    return {"effacees": len(series)}


@routeur.post("", status_code=201)
def creer(contenu: dict[str, Any]) -> dict[str, Any]:
    e = _modele(contenu)
    _verifier_dossier(e)
    doc = entrepot().ecrire(GENRE, e.en_json())
    _rattacher(doc["id"], e.dossier)
    return _vue(doc)


@routeur.get("/{id}")
def lire(id: str) -> dict[str, Any]:
    return _vue(_lire(id))


@routeur.put("/{id}")
def remplacer(id: str, contenu: dict[str, Any]) -> dict[str, Any]:
    """Remplace l'entrée. L'ancienne version reste dans l'historique : on peut toujours
    retrouver ce qui avait été écrit au moment de la décision."""
    _lire(id)
    e = _modele(contenu)
    _verifier_dossier(e)
    doc = entrepot().ecrire(GENRE, e.en_json(), id=id)
    _rattacher(id, e.dossier)
    return _vue(doc)


@routeur.delete("/{id}")
def supprimer(id: str) -> dict[str, bool]:
    _lire(id)
    return {"supprime": entrepot().supprimer(GENRE, id)}


class Observation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    date: dt.date
    description: str = Field(min_length=1, max_length=5000)
    ecart: str = ""
    issues: dict[str, bool | None] = Field(default_factory=dict)  # id de prévision → survenu ?


@routeur.post("/{id}/resultat")
def documenter_resultat(id: str, obs: Observation) -> dict[str, Any]:
    """Documente le résultat observé et l'issue de chaque prévision."""
    doc = _lire(id)
    c = dict(doc["contenu"])
    ids = {p["id"] for p in c.get("previsions", [])}
    inconnues = set(obs.issues) - ids
    if inconnues:
        raise HTTPException(422, f"prévisions inconnues : {', '.join(sorted(inconnues))}")
    c["previsions"] = [{**p, "issue": obs.issues.get(p["id"], p.get("issue"))} for p in c.get("previsions", [])]
    c["resultat"] = {"date": obs.date.isoformat(), "description": obs.description, "ecart": obs.ecart}
    e = _modele(c)
    return _vue(entrepot().ecrire(GENRE, e.en_json(), id=id))


@routeur.put("/{id}/diagnostic")
def enregistrer_diagnostic(id: str, d: Diagnostic) -> dict[str, Any]:
    doc = _lire(id)
    try:
        pistes = diagnostiquer(d.reponses)
    except ValueError as err:
        raise HTTPException(422, str(err)) from err
    c = {**doc["contenu"], "diagnostic": {**d.model_dump(mode="json"),
                                          "date": (d.date or dt.date.today()).isoformat()}}
    e = _modele(c)
    vue = _vue(entrepot().ecrire(GENRE, e.en_json(), id=id))
    return {**vue, "pistes": pistes}
