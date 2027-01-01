"""Exercices de calibration : des questions à réponse connue pour s'entraîner vite.

Les vraies décisions du journal ne se résolvent qu'au bout de plusieurs mois. Ces
exercices produisent en quelques minutes des dizaines de prévisions résolues, sur des
faits stables et vérifiables (calculs refaits par les tests, définitions du SI, résolutions
de l'UAI, textes juridiques datés). Leurs scores sont **toujours séparés** de ceux des
décisions réelles : genre de document distinct, route distincte, page distincte.

Deux formats classiques de l'étude de la confiance :
- « vrai ou faux » avec un degré de confiance de 50 % à 100 % dans la réponse choisie ;
- intervalle à 80 % : deux bornes entre lesquelles la vraie valeur a, selon vous,
  80 % de chances de se trouver. Un bon calibrage en contient environ 8 sur 10.
"""

from __future__ import annotations

import json
import random
from functools import cache
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from decision_lab.journal.calibration import analyse, brier, wilson

GENRE = "exercice"
NIVEAU_INTERVALLE = 0.8
MAX_QUESTIONS_SERIE = 50


@cache
def banque() -> dict[str, dict[str, Any]]:
    donnees = json.loads(Path(__file__).with_name("exercices.json").read_text(encoding="utf-8"))
    return {q["id"]: q for q in donnees["questions"]}


def enonce_public(q: dict[str, Any]) -> dict[str, Any]:
    """La question sans sa réponse."""
    return {k: q[k] for k in ("id", "type", "domaine", "enonce", "unite") if k in q}


def tirer(n: int, type_: str, deja_vues: set[str], graine: int | None) -> list[dict[str, Any]]:
    """Des questions pas encore vues d'abord ; on complète avec les autres si la banque est épuisée."""
    qs = [q for q in banque().values() if type_ == "tous" or q["type"] == type_]
    rng = random.Random(graine)
    neuves = [q for q in qs if q["id"] not in deja_vues]
    vues = [q for q in qs if q["id"] in deja_vues]
    rng.shuffle(neuves)
    rng.shuffle(vues)
    return [enonce_public(q) | {"deja_vue": q["id"] in deja_vues} for q in (neuves + vues)[:n]]


class Reponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: str = Field(pattern=r"^[a-z0-9-]{1,60}$")
    choix: bool | None = None
    confiance: float | None = Field(default=None, ge=0.5, le=1.0)
    bas: float | None = Field(default=None, allow_inf_nan=False)
    haut: float | None = Field(default=None, allow_inf_nan=False)

    @model_validator(mode="after")
    def coherence(self) -> "Reponse":
        q = banque().get(self.question)
        if q is None:
            raise ValueError(f"question inconnue : {self.question}")
        if q["type"] == "binaire":
            if self.choix is None or self.confiance is None:
                raise ValueError(f"{self.question} : choix (vrai/faux) et confiance (0,5 à 1) attendus")
        else:
            if self.bas is None or self.haut is None:
                raise ValueError(f"{self.question} : bornes bas et haut attendues")
            if self.bas > self.haut:
                raise ValueError(f"{self.question} : la borne basse dépasse la borne haute")
        return self


class Serie(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reponses: list[Reponse] = Field(min_length=1, max_length=MAX_QUESTIONS_SERIE)
    type_serie: Literal["tous", "binaire", "intervalle"] = "tous"

    @model_validator(mode="after")
    def sans_doublon(self) -> "Serie":
        ids = [r.question for r in self.reponses]
        if len(ids) != len(set(ids)):
            raise ValueError("une même question apparaît deux fois dans la série")
        return self


def corriger(r: Reponse) -> tuple[dict[str, Any], dict[str, Any]]:
    """(réponse à conserver, correction à afficher), calculées côté serveur à partir de la banque."""
    q = banque()[r.question]
    if q["type"] == "binaire":
        juste = r.choix == q["reponse"]
        saisie = {"choix": r.choix, "confiance": r.confiance}
        attendu = {"reponse": q["reponse"]}
    else:
        juste = r.bas <= q["valeur"] <= r.haut
        saisie = {"bas": r.bas, "haut": r.haut}
        attendu = {"valeur": q["valeur"]}
    return {"question": q["id"], "type": q["type"], **saisie, "juste": juste}, {
        **enonce_public(q), **saisie, **attendu, "juste": juste,
        "explication": q["explication"], "source": q["source"]}


def _paires_binaires(sessions: list[dict[str, Any]]) -> list[tuple[float, int]]:
    return [(float(r["confiance"]), 1 if r["juste"] else 0)
            for s in sessions for r in s["contenu"].get("reponses", []) if r.get("type") == "binaire"]


def _intervalles(sessions: list[dict[str, Any]]) -> list[bool]:
    return [bool(r["juste"]) for s in sessions for r in s["contenu"].get("reponses", [])
            if r.get("type") == "intervalle"]


def bilan(sessions: list[dict[str, Any]], minimum: int) -> dict[str, Any]:
    """Enveloppe CONTRATS §2 pour l'ensemble des exercices (jamais mêlée aux décisions réelles)."""
    paires = _paires_binaires(sessions)
    env = analyse(paires, minimum)
    r = env["resultat"]
    if paires:
        conf = sum(p for p, _ in paires) / len(paires)
        taux = sum(o for _, o in paires) / len(paires)
        r["confiance_moyenne"] = conf
        r["taux_de_reussite"] = taux
        r["exces_de_confiance"] = conf - taux
        r["ic_taux_de_reussite"] = wilson(sum(o for _, o in paires), len(paires))
    its = _intervalles(sessions)
    k, n = sum(its), len(its)
    ic = wilson(k, n)
    verdict = None
    if n >= minimum:
        if ic[1] < NIVEAU_INTERVALLE:
            verdict = "trop_etroits"
        elif ic[0] > NIVEAU_INTERVALLE:
            verdict = "trop_larges"
        else:
            verdict = "compatibles"
    r["intervalles"] = {"n": n, "contenant_la_valeur": k, "taux": (k / n) if n else None,
                        "ic": ic, "cible": NIVEAU_INTERVALLE, "minimum": minimum, "verdict": verdict}
    r["series"] = [{"id": s["id"], "date": s["contenu"].get("date"), "n": len(s["contenu"].get("reponses", [])),
                    "justes": sum(bool(x["juste"]) for x in s["contenu"].get("reponses", []))}
                   for s in sorted(sessions, key=lambda s: s["contenu"].get("date", ""), reverse=True)]
    r["questions_vues"] = len({x["question"] for s in sessions for x in s["contenu"].get("reponses", [])})
    r["questions_disponibles"] = len(banque())
    env["hypotheses"] = [
        "Vrai ou faux : la confiance porte sur la réponse choisie (50 % = au hasard, 100 % = certain).",
        f"Intervalles : chaque intervalle est censé contenir la vraie valeur avec une probabilité de {NIVEAU_INTERVALLE:.0%}.",
        *env["hypotheses"],
    ]
    env["limites"] = [
        "Questions de culture générale et de calcul : une bonne calibration ici ne garantit pas "
        "une bonne calibration sur vos propres décisions, où l'information et les enjeux diffèrent.",
        "La banque de questions est petite : après quelques séries, les questions reviennent et la "
        "mémoire de la correction fausse la mesure (les questions déjà vues sont signalées).",
        *env["limites"],
    ]
    # L'avertissement générique (« prévisions résolues ») est redit dans le panneau, en termes d'exercices.
    env["avertissements"] = [x for x in env["avertissements"] if not x.startswith("Seulement")]
    if n and n < minimum:
        env["avertissements"].append(
            f"Intervalles : {n} réponse(s) seulement ; un verdict demande au moins {minimum} intervalles.")
    return env


def resume_serie(corrections: list[dict[str, Any]]) -> dict[str, Any]:
    binaires = [(c["confiance"], 1 if c["juste"] else 0) for c in corrections if c["type"] == "binaire"]
    its = [c["juste"] for c in corrections if c["type"] == "intervalle"]
    return {
        "n": len(corrections),
        "justes": sum(c["juste"] for c in corrections),
        "brier": brier(binaires) if binaires else None,
        "confiance_moyenne": (sum(p for p, _ in binaires) / len(binaires)) if binaires else None,
        "taux_binaires": (sum(o for _, o in binaires) / len(binaires)) if binaires else None,
        "intervalles": {"n": len(its), "contenant_la_valeur": sum(its)},
    }
