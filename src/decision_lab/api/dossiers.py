"""Dossiers : la question centrale qui relie les lentilles (CONTRATS §3).

Un dossier ne contient pas les lentilles : il les référence (`liens`), et chaque
lentille pointe vers lui par `dossier: <id>`. La lecture d'un dossier résout les
deux sens, si bien qu'une lentille créée par un autre module avec `dossier: id`
apparaît sans que le dossier ait été modifié.
"""

from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from decision_lab.stockage import entrepot, verifier_nom

routeur = APIRouter(prefix="/api/dossiers", tags=["dossiers"])

GENRE = "dossier"
LENTILLES_UNIQUES = ("carte", "decision", "futurs", "strategie")
LENTILLES_MULTIPLES = ("critique", "journal")
LENTILLES = LENTILLES_UNIQUES + LENTILLES_MULTIPLES


class Liens(BaseModel):
    model_config = ConfigDict(extra="forbid")
    carte: str | None = None
    decision: str | None = None
    futurs: str | None = None
    strategie: str | None = None
    critique: list[str] = Field(default_factory=list)
    journal: list[str] = Field(default_factory=list)


class Dossier(BaseModel):
    model_config = ConfigDict(extra="allow")  # champs ajoutés par d'autres modules : conservés
    question: str = Field(min_length=1, max_length=2000)
    objectif: str = ""
    horizon: str = ""
    contexte: str = ""
    fictif: bool = False
    etiquettes: list[str] = Field(default_factory=list)
    liens: Liens = Field(default_factory=Liens)
    parcours: str | None = Field(default=None, pattern=r"^[a-z0-9-]{1,40}$")  # parcours guidé associé (#/parcours/<id>)


class MajDossier(BaseModel):
    model_config = ConfigDict(extra="allow")
    question: str | None = Field(default=None, min_length=1, max_length=2000)
    objectif: str | None = None
    horizon: str | None = None
    contexte: str | None = None
    etiquettes: list[str] | None = None


class Liaison(BaseModel):
    genre: str
    id: str


def _titre(doc: dict[str, Any]) -> str:
    c = doc["contenu"]
    for cle in ("titre", "question", "libelle", "situation", "nom"):
        if isinstance(c.get(cle), str) and c[cle].strip():
            return c[cle].strip()[:160]
    return f"{doc['genre']} {doc['id']}"


def _resume(doc: dict[str, Any]) -> dict[str, Any]:
    return {"genre": doc["genre"], "id": doc["id"], "titre": _titre(doc), "modifie": doc["modifie"],
            "fictif": bool(doc["contenu"].get("fictif"))}


def _lire(id: str) -> dict[str, Any]:
    verifier_nom(GENRE, id)
    doc = entrepot().lire(GENRE, id)
    if not doc:
        raise HTTPException(404, "dossier introuvable")
    return doc


def _references(contenu: dict[str, Any]) -> list[tuple[str, str]]:
    liens = contenu.get("liens") or {}
    refs = []
    for g in LENTILLES:
        v = liens.get(g)
        for i in (v if isinstance(v, list) else [v] if v else []):
            refs.append((g, i))
    return refs


def _reevaluations(journaux: list[dict[str, Any]]) -> list[dict[str, Any]]:
    aujourd_hui = date.today().isoformat()
    sortie = []
    for j in journaux:
        c = j["contenu"]
        d = c.get("date_reevaluation")
        if d and not c.get("resultat"):
            sortie.append({"id": j["id"], "titre": _titre(j), "date": d, "en_retard": d < aujourd_hui})
    return sorted(sortie, key=lambda r: r["date"])


def resoudre(doc: dict[str, Any]) -> dict[str, Any]:
    """Dossier + lentilles résolues (liens explicites et documents qui pointent vers lui)."""
    e = entrepot()
    vus: dict[tuple[str, str], dict[str, Any]] = {}
    for g, i in _references(doc["contenu"]):
        try:
            cible = e.lire(g, i)
        except ValueError:
            cible = None
        vus[(g, i)] = {**_resume(cible), "lie": True} if cible else \
            {"genre": g, "id": i, "titre": None, "manquant": True, "lie": True}
    for cible in e.chercher("dossier", doc["id"], list(LENTILLES)):
        vus.setdefault((cible["genre"], cible["id"]), {**_resume(cible), "lie": False})
    lentilles = {g: [v for (gg, _), v in vus.items() if gg == g] for g in LENTILLES}
    journaux = [e.lire("journal", v["id"]) for v in lentilles["journal"] if not v.get("manquant")]
    return {**doc, "lentilles": lentilles, "reevaluations": _reevaluations([j for j in journaux if j])}


@routeur.get("")
def lister() -> list[dict[str, Any]]:
    """Dossiers, du plus récemment modifié au plus ancien, avec le décompte de leurs lentilles."""
    sortie = []
    for doc in entrepot().lister(GENRE):
        r = resoudre(doc)
        sortie.append({
            "id": doc["id"], "question": doc["contenu"].get("question", ""),
            "objectif": doc["contenu"].get("objectif", ""), "horizon": doc["contenu"].get("horizon", ""),
            "fictif": bool(doc["contenu"].get("fictif")), "etiquettes": doc["contenu"].get("etiquettes", []),
            "modifie": doc["modifie"],
            "lentilles": {g: len([v for v in l if not v.get("manquant")]) for g, l in r["lentilles"].items()},
            "prochaine_reevaluation": r["reevaluations"][0] if r["reevaluations"] else None,
        })
    return sortie


@routeur.post("", status_code=201)
def creer(d: Dossier) -> dict[str, Any]:
    contenu = d.model_dump()
    contenu["question"] = contenu["question"].strip()
    for g, i in _references(contenu):
        if not entrepot().lire(g, i):
            raise HTTPException(404, f"{g} {i} introuvable")
    return resoudre(entrepot().ecrire(GENRE, contenu))


@routeur.get("/{id}")
def lire(id: str) -> dict[str, Any]:
    return resoudre(_lire(id))


@routeur.patch("/{id}")
def modifier(id: str, maj: MajDossier) -> dict[str, Any]:
    doc = _lire(id)
    contenu = {**doc["contenu"], **maj.model_dump(exclude_unset=True, exclude_none=True)}
    contenu.pop("liens", None)
    contenu["liens"] = doc["contenu"].get("liens", Liens().model_dump())  # les liens passent par /liens
    return resoudre(entrepot().ecrire(GENRE, contenu, id=id))


@routeur.delete("/{id}")
def supprimer(id: str) -> dict[str, Any]:
    """Supprime le dossier (archivé dans l'historique). Les lentilles sont conservées."""
    _lire(id)
    entrepot().supprimer(GENRE, id)
    return {"supprime": True, "lentilles_conservees": True}


@routeur.post("/{id}/liens")
def lier(id: str, l: Liaison) -> dict[str, Any]:
    if l.genre not in LENTILLES:
        raise HTTPException(400, f"genre non reliable : {l.genre} (attendu : {', '.join(LENTILLES)})")
    doc = _lire(id)
    verifier_nom(l.genre, l.id)
    cible = entrepot().lire(l.genre, l.id)
    if not cible:
        raise HTTPException(404, f"{l.genre} {l.id} introuvable")
    contenu = dict(doc["contenu"])
    liens = Liens(**(contenu.get("liens") or {})).model_dump()
    if l.genre in LENTILLES_MULTIPLES:
        if l.id not in liens[l.genre]:
            liens[l.genre].append(l.id)
    else:
        liens[l.genre] = l.id
    contenu["liens"] = liens
    entrepot().ecrire(GENRE, contenu, id=id)
    if not cible["contenu"].get("dossier"):  # la lentille pointe vers le dossier, si elle ne pointe nulle part
        entrepot().ecrire(l.genre, {**cible["contenu"], "dossier": id}, id=l.id)
    return lire(id)


@routeur.delete("/{id}/liens/{genre}/{doc_id}")
def delier(id: str, genre: str, doc_id: str) -> dict[str, Any]:
    if genre not in LENTILLES:
        raise HTTPException(400, "genre non reliable")
    doc = _lire(id)
    contenu = dict(doc["contenu"])
    liens = Liens(**(contenu.get("liens") or {})).model_dump()
    if genre in LENTILLES_MULTIPLES:
        liens[genre] = [x for x in liens[genre] if x != doc_id]
    elif liens[genre] == doc_id:
        liens[genre] = None
    contenu["liens"] = liens
    entrepot().ecrire(GENRE, contenu, id=id)
    verifier_nom(genre, doc_id)
    cible = entrepot().lire(genre, doc_id)
    if cible and cible["contenu"].get("dossier") == id:
        entrepot().ecrire(genre, {**cible["contenu"], "dossier": None}, id=doc_id)
    return lire(id)
