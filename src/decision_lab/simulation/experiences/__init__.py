"""Simulation Playground : une expérience = un fichier `experiences/<id>.py`.

Format commun (partagé avec le rôle `decision`, propriétaire de ses propres fichiers) :

    FICHE = {
        "id": "files-attente",            # = nom du fichier, [a-z0-9-] (tirets → soulignés pour le module Python)
        "numero": 5,                      # numéro dans le mandat §11 (ordre d'affichage)
        "titre": "...", "sous_titre": "...",
        "auteur": "modelisation",         # rôle propriétaire
        "probleme": "texte (plusieurs paragraphes séparés par \\n\\n)",
        "prediction": {"question": "...", "type": "nombre", "min": 0, "max": 100, "pas": 1, "unite": "%"},
                      # ou {"question": "...", "type": "choix", "choix": [{"valeur": "a", "libelle": "..."}]}
        "parametres": [{"id": "rho", "libelle": "...", "min": 0, "max": 1, "pas": 0.01, "defaut": 0.8,
                        "unite": "", "aide": "..."}],
                      # ou {"id", "libelle", "choix": [{"valeur", "libelle"}], "defaut"}
        "situations": [{"id": "calme", "libelle": "...", "parametres": {"rho": 0.5}}],   # comparaison
        "mecanismes": ["..."], "limites": ["..."], "application": "texte",
        "references": [],                 # clés de docs/bibliotheque/references.yaml, seulement si vérifiables
        "comparaison_graphique": 0,       # indice du graphique superposé pour comparer les situations (None : tableau seul)
        "rendu_sur_mesure": False,        # True : l'interface charge web/modules/experiences/<id>.js
    }

    def simuler(p: dict, graine: int) -> dict:
        # p : paramètres validés (valeurs par défaut complétées, bornes vérifiées)
        return {
            "reponse": 42.0 | "a",        # réponse à la question de prédiction (même type)
            "chiffres": [{"libelle": "...", "valeur": 1.2, "unite": "h"}],
            "graphiques": [{"type": "courbes|bandes|histogramme|tornade|nuage|repartition",
                            "titre": "...", "donnees": {...}, "options": {...}}],   # format de web/ui/graphiques.js
            "commentaire": "ce que montre ce résultat (facultatif)",
            "hypotheses": [...], "limites": [...], "avertissements": [...],        # facultatif
            "tirages": 1000,                                                       # facultatif
        }

Côté interface, un fichier facultatif `web/modules/experiences/<id>.js` peut exporter
`rendre(el, reponse, { fiche, html })` pour un rendu sur mesure ; sinon les `graphiques`
sont rendus par le module générique.
"""

from __future__ import annotations

import importlib
import math
import pkgutil
import re
from types import ModuleType
from typing import Any

_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,40}$")


class ErreurExperience(ValueError):
    pass


def modules() -> dict[str, ModuleType]:
    trouves = {}
    for info in pkgutil.iter_modules(__path__):
        if info.name.startswith("_"):
            continue
        m = importlib.import_module(f"{__name__}.{info.name}")
        fiche = getattr(m, "FICHE", None)
        if isinstance(fiche, dict) and callable(getattr(m, "simuler", None)) and _ID.match(fiche.get("id", "")):
            trouves[fiche["id"]] = m
    return trouves


def fiches() -> list[dict[str, Any]]:
    return sorted((m.FICHE for m in modules().values()), key=lambda f: (f.get("numero", 99), f["id"]))


def valider(fiche: dict[str, Any], p: dict[str, Any] | None) -> dict[str, Any]:
    p = dict(p or {})
    sortie = {}
    for spec in fiche.get("parametres", []):
        k = spec["id"]
        v = p.pop(k, spec.get("defaut"))
        if "choix" in spec:
            valeurs = [c["valeur"] for c in spec["choix"]]
            if v not in valeurs:
                raise ErreurExperience(f"{k} : valeur hors des choix")
        else:
            try:
                v = float(v)
            except (TypeError, ValueError) as e:
                raise ErreurExperience(f"{k} : nombre attendu") from e
            if not math.isfinite(v) or v < spec["min"] or v > spec["max"]:
                raise ErreurExperience(f"{k} : {v} hors de [{spec['min']}, {spec['max']}]")
            if float(spec.get("pas", 1)).is_integer() and float(spec["min"]).is_integer():
                v = int(round(v))
        sortie[k] = v
    if p:
        raise ErreurExperience("paramètres inconnus : " + ", ".join(p))
    return sortie


def _graphique(r: dict[str, Any], fiche: dict[str, Any]) -> dict[str, Any] | None:
    i = fiche.get("comparaison_graphique", 0)
    g = r.get("graphiques") or []
    return g[i] if isinstance(i, int) and 0 <= i < len(g) else None


def executer(ident: str, p: dict[str, Any] | None, graine: int, comparer: bool = True) -> dict[str, Any]:
    m = modules().get(ident)
    if m is None:
        raise KeyError(ident)
    fiche = m.FICHE
    params = valider(fiche, p)
    r = m.simuler(params, graine)
    comparaison = []
    if comparer:
        for s in fiche.get("situations", []):
            ps = valider(fiche, {**params, **s.get("parametres", {})})
            rs = m.simuler(ps, graine)
            comparaison.append({"id": s["id"], "libelle": s["libelle"], "parametres": ps,
                                "reponse": rs.get("reponse"), "chiffres": rs.get("chiffres", []),
                                "graphique": _graphique(rs, fiche)})
    return {
        "resultat": {"parametres": params, **{k: v for k, v in r.items()
                                              if k not in ("hypotheses", "limites", "avertissements", "tirages")},
                     "comparaison": comparaison},
        "hypotheses": r.get("hypotheses", []),
        "limites": r.get("limites", fiche.get("limites", [])),
        "avertissements": r.get("avertissements", []),
        "graine": graine,
        **({"tirages": r["tirages"]} if "tirages" in r else {}),
    }
