"""Journal des décisions (mandat §10, livraison 7) : modèle de données.

Une entrée consigne une décision *au moment où elle est prise*, avec des
prévisions probabilistes explicites (« P(événement) = 70 % d'ici telle date »),
puis, plus tard, le résultat observé, l'issue de chaque prévision et un
diagnostic guidé. Tout reste local ; aucun transfert vers l'extérieur.
"""

from __future__ import annotations

import datetime as dt
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Statut = Literal["fait", "observation", "hypothese", "intuition"]
Confiance = Literal["faible", "moyenne", "forte"]


class Hypothese(BaseModel):
    model_config = ConfigDict(extra="forbid")
    texte: str = Field(min_length=1, max_length=1000)
    statut: Statut = "hypothese"


class Option(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(min_length=1, max_length=40)
    libelle: str = Field(min_length=1, max_length=300)
    description: str = ""


class Prevision(BaseModel):
    """Prévision binaire vérifiable : « P(evenement) = probabilite d'ici echeance »."""

    model_config = ConfigDict(extra="forbid")
    id: str = Field(min_length=1, max_length=40)
    evenement: str = Field(min_length=1, max_length=500)
    probabilite: float = Field(ge=0, le=1)
    echeance: dt.date | None = None
    issue: bool | None = None  # None : pas encore résolue
    note: str = ""


class Resultat(BaseModel):
    model_config = ConfigDict(extra="forbid")
    date: dt.date
    description: str = Field(min_length=1, max_length=5000)
    ecart: str = ""  # ce qui diffère de l'anticipation, en mots


class Diagnostic(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reponses: dict[str, str] = Field(default_factory=dict)
    hypotheses_fausses: list[int] = Field(default_factory=list)  # indices dans `hypotheses`
    categories_retenues: list[str] = Field(default_factory=list)  # choix de l'utilisateur
    lecon: str = ""
    date: dt.date | None = None


class Entree(BaseModel):
    model_config = ConfigDict(extra="forbid")
    dossier: str | None = None
    titre: str = Field(min_length=1, max_length=300)
    date: dt.date
    situation: str = ""
    informations: list[str] = Field(default_factory=list)
    hypotheses: list[Hypothese] = Field(default_factory=list)
    options: list[Option] = Field(default_factory=list)
    option_choisie: str | None = None
    decision: str = Field(min_length=1, max_length=2000)
    raisons: list[str] = Field(default_factory=list)
    confiance: Confiance = "moyenne"
    resultats_anticipes: str = ""
    previsions: list[Prevision] = Field(default_factory=list)
    risques: list[str] = Field(default_factory=list)
    date_reevaluation: dt.date | None = None
    resultat: Resultat | None = None
    diagnostic: Diagnostic | None = None
    fictif: bool = False
    etiquettes: list[str] = Field(default_factory=list)

    @field_validator("informations", "raisons", "risques", "etiquettes")
    @classmethod
    def _sans_vides(cls, v: list[str]) -> list[str]:
        return [x.strip() for x in v if x and x.strip()]

    @model_validator(mode="after")
    def _coherence(self) -> "Entree":
        ids = [o.id for o in self.options]
        if len(set(ids)) != len(ids):
            raise ValueError("identifiants d'options en double")
        if self.option_choisie and self.option_choisie not in ids:
            raise ValueError("option_choisie ne correspond à aucune option")
        pids = [p.id for p in self.previsions]
        if len(set(pids)) != len(pids):
            raise ValueError("identifiants de prévisions en double")
        if self.date_reevaluation and self.date_reevaluation < self.date:
            raise ValueError("la date de réévaluation précède la date de décision")
        if self.resultat and self.resultat.date < self.date:
            raise ValueError("le résultat est daté d'avant la décision")
        if self.diagnostic:
            n = len(self.hypotheses)
            if any(i < 0 or i >= n for i in self.diagnostic.hypotheses_fausses):
                raise ValueError("hypothèse désignée inexistante")
        return self

    def en_json(self) -> dict:
        return self.model_dump(mode="json")
