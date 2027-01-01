"""API Critical Thinking : méthodes, biais, analyse par règles, mise à jour bayésienne.
Les examens sont enregistrés par l'API générique : /api/documents/critique."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from decision_lab import critique as ct
from decision_lab.bibliotheque.rendu import creer_moteur
from decision_lab.critique import bayes, regles
from decision_lab.modeles import glossaire, references, typo

routeur = APIRouter(prefix="/api/critique", tags=["esprit critique"])


def _md(texte: str) -> str:
    env = {"references": references(), "glossaire": glossaire(), "url_glossaire": "/bibliotheque/18-glossaire/index.html"}
    return creer_moteur().render(str(texte or ""), env)


@routeur.get("/methodes")
def lister_methodes() -> list[dict]:
    return [{"id": m["id"], "titre": m["titre"], "accroche": typo(m.get("accroche", ""))} for m in ct.methodes()]


@routeur.get("/methodes/{id}")
def lire_methode(id: str) -> dict:
    m = next((x for x in ct.methodes() if x["id"] == id), None)
    if not m:
        raise HTTPException(404, "méthode inconnue")
    sortie = {k: typo(v) for k, v in m.items()}
    sortie["application"] = [{**q, "question": typo(q["question"])} for q in m.get("application", [])]
    for champ in ("objectif", "fonctionnement", "avantages", "limites", "exemple", "exercice", "correction"):
        if champ in m:
            sortie[champ + "_html"] = _md(m[champ])
    return sortie


@routeur.get("/biais")
def lister_biais() -> list[dict]:
    return [{k: typo(v) for k, v in b.items()} for b in ct.biais()]


class Examen(BaseModel):
    affirmation: str = Field("", max_length=4000)
    examen: dict[str, Any] = Field(default_factory=dict)


@routeur.post("/analyse")
def analyser(corps: Examen) -> dict:
    texte = regles.analyser_texte(corps.affirmation)
    lacunes = regles.analyser_examen(corps.examen) if corps.examen else []
    return {
        "resultat": {"indices_texte": texte, "lacunes": lacunes, "bilan": regles.bilan(corps.examen)},
        "hypotheses": ["Règles explicites et publiques, appliquées mot à mot au texte et à la structure de l'examen."],
        "limites": regles.LIMITES_OUTIL,
        "avertissements": [] if corps.affirmation.strip() else ["Affirmation vide : rien à examiner."],
        "maillon_faible": regles.maillon_faible(corps.examen),
    }


class IndiceEntree(BaseModel):
    libelle: str = "indice"
    rapport: float | None = None
    p_si_vrai: float | None = None
    p_si_faux: float | None = None


class BayesEntree(BaseModel):
    apriori: float
    indices: list[IndiceEntree] = Field(default_factory=list, max_length=50)


@routeur.post("/bayes")
def mise_a_jour(corps: BayesEntree) -> dict:
    try:
        ind = [bayes.indice(i.libelle, i.rapport, i.p_si_vrai, i.p_si_faux) for i in corps.indices]
        res = bayes.mettre_a_jour(corps.apriori, ind)
    except bayes.ErreurBayes as exc:
        raise HTTPException(422, str(exc)) from exc
    avert = []
    if any(abs(e["poids_decibans"]) > 20 for e in res["etapes"]):
        avert.append("Un indice a un rapport de vraisemblance supérieur à 100 (ou inférieur à 1/100) : est-il vraiment aussi probant ?")
    if len(ind) >= 4:
        avert.append("Plus les indices sont nombreux, plus l'hypothèse d'indépendance devient douteuse.")
    return {"resultat": res, "hypotheses": bayes.HYPOTHESES, "limites": bayes.LIMITES, "avertissements": avert}
