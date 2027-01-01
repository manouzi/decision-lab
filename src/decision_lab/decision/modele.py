"""Lecture d'un document `decision` (CONTRATS §5) en un problème calculable."""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

import numpy as np

# Du plus fragile au plus solide (règle du maillon faible, CONTRATS §2).
SOLIDITE = {"intuition": 0, "incertain": 0, "hypothese": 1, "observation": 2, "fait": 3, "demontre": 3}
OPERATEURS = {
    ">=": lambda a, b: a >= b,
    ">": lambda a, b: a > b,
    "<=": lambda a, b: a <= b,
    "<": lambda a, b: a < b,
    "==": lambda a, b: a == b,
}


class ErreurDecision(ValueError):
    """Document de décision incomplet ou incohérent."""


@dataclass
class Critere:
    id: str
    libelle: str
    sens: str  # "max" | "min"
    poids: float
    nature: str  # "quantitatif" | "ordinal" | "qualitatif"
    unite: str | None = None
    echelle: list[str] | None = None  # ordinal : niveaux du plus bas au plus haut
    conversion_numerique: bool = False  # ordinal : intervalles égaux acceptés par l'utilisateur
    contrainte: dict[str, Any] | None = None
    priorite: int | None = None  # lexicographique (1 = le plus important)
    aspiration: float | str | None = None  # seuil de satisfaction (satisficing)
    domaine: tuple[float, float] | None = None  # valeurs physiquement possibles (ex. [0, 1] pour une probabilité)

    @property
    def ordonnable(self) -> bool:
        return self.nature in ("quantitatif", "ordinal")

    @property
    def numerique(self) -> bool:
        return self.nature == "quantitatif" or (self.nature == "ordinal" and self.conversion_numerique)


@dataclass
class Probleme:
    question: str
    options: list[dict[str, Any]]
    criteres: list[Critere]
    # brut[i][j] : valeur saisie ; ordre[i, j] : valeur ordonnable (niveau pour l'ordinal), NaN si absente
    brut: list[list[Any]]
    ordre: np.ndarray
    bas: np.ndarray  # borne basse de l'incertitude (NaN si non renseignée)
    haut: np.ndarray
    statuts: list[list[str | None]]
    avertissements: list[str] = field(default_factory=list)

    @property
    def ids_options(self) -> list[str]:
        return [o["id"] for o in self.options]

    def libelle_option(self, i: int) -> str:
        return self.options[i].get("libelle", self.options[i]["id"])

    def indices(self, filtre) -> list[int]:
        return [j for j, c in enumerate(self.criteres) if filtre(c)]

    # --- contraintes éliminatoires -------------------------------------------------
    def eliminations(self) -> dict[int, list[dict[str, Any]]]:
        """Pour chaque option éliminée : la liste des contraintes qu'elle ne respecte pas."""
        res: dict[int, list[dict[str, Any]]] = {}
        for j, c in enumerate(self.criteres):
            if not c.contrainte:
                continue
            op = c.contrainte.get("operateur", ">=")
            seuil = c.contrainte.get("seuil")
            if op not in OPERATEURS or seuil is None:
                continue
            seuil_ordre = self.niveau(j, seuil)
            for i in range(len(self.options)):
                v = self.ordre[i, j]
                if math.isnan(v) or seuil_ordre is None:
                    continue
                if not OPERATEURS[op](v, seuil_ordre):
                    res.setdefault(i, []).append({
                        "critere": c.id, "libelle": c.libelle, "operateur": op,
                        "seuil": seuil, "valeur": self.brut[i][j],
                    })
        return res

    def niveau(self, j: int, valeur: Any) -> float | None:
        """Valeur ordonnable d'une saisie pour le critère j (niveau pour l'ordinal)."""
        c = self.criteres[j]
        if valeur is None or valeur == "":
            return None
        if c.nature == "ordinal" and c.echelle and isinstance(valeur, str):
            if valeur not in c.echelle:
                return None
            return float(c.echelle.index(valeur))
        if c.nature == "qualitatif":
            return None
        try:
            return float(valeur)
        except (TypeError, ValueError):
            return None

    def maillon_faible(self, criteres: list[int], options: list[int] | None = None) -> dict[str, Any] | None:
        pire = None
        for i in options if options is not None else range(len(self.options)):
            for j in criteres:
                s = self.statuts[i][j]
                if s is None:
                    continue
                if pire is None or SOLIDITE.get(s, 0) < SOLIDITE.get(pire[2], 0):
                    pire = (i, j, s)
        if pire is None:
            return None
        i, j, s = pire
        return {"ref": f"{self.options[i]['id']}/{self.criteres[j].id}",
                "libelle": f"{self.libelle_option(i)} × {self.criteres[j].libelle}", "statut": s}


def lire_probleme(doc: dict[str, Any]) -> Probleme:
    """Accepte un document brut ou enveloppé par l'entrepôt (`contenu`)."""
    if "contenu" in doc and "options" not in doc:
        doc = doc["contenu"]
    options = [o for o in doc.get("options", []) if o.get("id")]
    if len(options) < 2:
        raise ErreurDecision("Il faut au moins deux options pour comparer.")
    ids = [o["id"] for o in options]
    if len(set(ids)) != len(ids):
        raise ErreurDecision("Identifiants d'options en double.")
    criteres: list[Critere] = []
    for c in doc.get("criteres", []):
        if not c.get("id"):
            continue
        nature = c.get("nature", "quantitatif")
        if nature not in ("quantitatif", "ordinal", "qualitatif"):
            raise ErreurDecision(f"Nature inconnue pour le critère {c['id']} : {nature}")
        sens = c.get("sens", "max")
        if sens not in ("max", "min"):
            raise ErreurDecision(f"Sens inconnu pour le critère {c['id']} : {sens}")
        poids = float(c.get("poids") or 0.0)
        if poids < 0:
            raise ErreurDecision(f"Poids négatif pour le critère {c['id']}.")
        criteres.append(Critere(
            id=c["id"], libelle=c.get("libelle", c["id"]), sens=sens, poids=poids, nature=nature,
            unite=c.get("unite"), echelle=c.get("echelle"),
            conversion_numerique=bool(c.get("conversion_numerique", False)),
            contrainte=c.get("contrainte"), priorite=c.get("priorite"), aspiration=c.get("aspiration"),
            domaine=tuple(map(float, c["domaine"])) if c.get("domaine") else None,
        ))
    if not criteres:
        raise ErreurDecision("Aucun critère défini.")
    n, m = len(options), len(criteres)
    evals = doc.get("evaluations", {}) or {}
    brut: list[list[Any]] = [[None] * m for _ in range(n)]
    statuts: list[list[str | None]] = [[None] * m for _ in range(n)]
    ordre = np.full((n, m), np.nan)
    bas = np.full((n, m), np.nan)
    haut = np.full((n, m), np.nan)
    p = Probleme(doc.get("question", ""), options, criteres, brut, ordre, bas, haut, statuts)
    manquants = []
    for i, o in enumerate(options):
        for j, c in enumerate(criteres):
            e = (evals.get(o["id"]) or {}).get(c.id)
            if e is None:
                if c.nature != "qualitatif":
                    manquants.append(f"{o.get('libelle', o['id'])} × {c.libelle}")
                continue
            if not isinstance(e, dict):
                e = {"valeur": e}
            brut[i][j] = e.get("valeur")
            statuts[i][j] = e.get("statut")
            v = p.niveau(j, e.get("valeur"))
            if v is not None:
                ordre[i, j] = v
            elif c.nature != "qualitatif" and e.get("valeur") not in (None, ""):
                p.avertissements.append(
                    f"Valeur illisible pour {o.get('libelle', o['id'])} × {c.libelle} : {e.get('valeur')!r}.")
            if c.nature == "quantitatif":
                for cle, tab in (("min", bas), ("max", haut)):
                    if e.get(cle) is not None:
                        try:
                            tab[i, j] = float(e[cle])
                        except (TypeError, ValueError):
                            pass
    if manquants:
        p.avertissements.append("Évaluations manquantes : " + ", ".join(manquants) + ".")
    return p
