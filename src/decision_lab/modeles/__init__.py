"""Mental Models (mandat §9) : contenus structurés, validation, rendu.

Chaque modèle vit dans `contenus/modeles/<id>.yaml` et porte les onze rubriques
du mandat. Le Markdown des rubriques est rendu par le moteur de la bibliothèque
(citations `[@cle]` résolues depuis docs/bibliotheque/references.yaml, renvois
`[[terme]]` vers le glossaire).
"""

from __future__ import annotations

import html as html_mod
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

from decision_lab import config
from decision_lab.bibliotheque.gabarits import format_reference
from decision_lab.bibliotheque.rendu import creer_moteur, etiquette_auteurs, normaliser

DOSSIER = config.RACINE / "contenus" / "modeles"
REFERENCES = config.DOCS / "bibliotheque" / "references.yaml"
GLOSSAIRE = config.DOCS / "bibliotheque" / "18-glossaire" / "glossaire.yaml"
EXPERIENCES = config.WEB / "modules" / "modeles" / "experiences"
URL_GLOSSAIRE = "/bibliotheque/18-glossaire/index.html"

FAMILLES = {
    "pensee": "Outils de pensée",
    "systemes": "Systèmes",
    "probabilites": "Probabilités et données",
    "decision": "Décision",
    "humains": "Interactions humaines",
    "biais": "Pièges du jugement",
}

# Les onze rubriques du mandat §9 → champ YAML.
RUBRIQUES = {
    "introduction": "Introduction simple",
    "explication": "Explication approfondie",
    "illustration": "Illustration visuelle",
    "exemple_professionnel": "Exemple professionnel",
    "exemple_quotidien": "Exemple de la vie quotidienne",
    "experience": "Expérience manipulable",
    "exercice": "Exercice",
    "correction": "Correction",
    "limites": "Limites du modèle",
    "associes": "Concepts associés",
    "sources": "Sources de référence",
}
MARKDOWN = ("introduction", "explication", "exemple_professionnel", "exemple_quotidien",
            "exercice", "correction")
TYPES_ILLUSTRATION = {"boucle", "chaine", "courbes", "barres", "matrice"}


def _lire(chemin: Path) -> Any:
    return yaml.safe_load(chemin.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def references() -> dict[str, dict]:
    return {str(k): v for k, v in (_lire(REFERENCES) or {}).items()} if REFERENCES.exists() else {}


@lru_cache(maxsize=1)
def glossaire() -> dict[str, dict]:
    index: dict[str, dict] = {}
    if GLOSSAIRE.exists():
        for g in _lire(GLOSSAIRE) or []:
            g = dict(g)
            g["definition_texte"] = re.sub(r"\[@[^\]]+\]", "", str(g.get("definition", ""))).replace("*", "")
            index[g["id"]] = g
            for v in [g["terme"], *g.get("variantes", [])]:
                index.setdefault(normaliser(v), g)
    return index


def charger_brut(dossier: Path = DOSSIER) -> dict[str, dict]:
    modeles = {}
    for f in sorted(dossier.glob("*.yaml")):
        if f.name.startswith("_"):
            continue
        m = _lire(f) or {}
        m.setdefault("id", f.stem)
        modeles[m["id"]] = m
    return modeles


def parcours(dossier: Path = DOSSIER) -> list[dict]:
    f = dossier / "_parcours.yaml"
    return list(_lire(f) or []) if f.exists() else []


def _associes(m: dict) -> list[dict]:
    sortie = []
    for a in m.get("associes") or []:
        sortie.append(a if isinstance(a, dict) else {"id": a, "relation": ""})
    return sortie


def valider(modeles: dict[str, dict] | None = None, dossier: Path = DOSSIER) -> list[str]:
    """Renvoie la liste des problèmes (vide si tout est conforme)."""
    modeles = modeles if modeles is not None else charger_brut(dossier)
    refs = references()
    erreurs = []
    for mid, m in modeles.items():
        lieu = f"modèle {mid}"
        if not m.get("titre"):
            erreurs.append(f"{lieu} : titre manquant")
        if m.get("famille") not in FAMILLES:
            erreurs.append(f"{lieu} : famille inconnue {m.get('famille')!r}")
        for champ, libelle in RUBRIQUES.items():
            if not m.get(champ):
                erreurs.append(f"{lieu} : rubrique manquante « {libelle} » ({champ})")
        ill = m.get("illustration") or {}
        if ill and ill.get("type") not in TYPES_ILLUSTRATION:
            erreurs.append(f"{lieu} : type d'illustration inconnu {ill.get('type')!r}")
        exp = m.get("experience") or {}
        if exp and not (EXPERIENCES / f"{exp.get('composant')}.js").exists():
            erreurs.append(f"{lieu} : composant d'expérience absent : {exp.get('composant')}.js")
        for a in _associes(m):
            if a["id"] not in modeles:
                erreurs.append(f"{lieu} : concept associé inconnu : {a['id']}")
        for cle in m.get("sources") or []:
            if cle not in refs:
                erreurs.append(f"{lieu} : source inconnue de references.yaml : {cle}")
        texte = " ".join(str(m.get(c, "")) for c in MARKDOWN)
        for cle in re.findall(r"\[@([\w:-]+)", texte):
            if cle not in refs:
                erreurs.append(f"{lieu} : citation inconnue : [@{cle}]")
        if not m.get("fictif", True):
            erreurs.append(f"{lieu} : les exemples doivent être fictifs")
    for pc in parcours(dossier):
        for mid in pc.get("modeles", []):
            if mid not in modeles:
                erreurs.append(f"parcours {pc.get('id')} : modèle inconnu {mid}")
    return erreurs


def typo(texte):
    """Apostrophe typographique pour les textes courts affichés tels quels."""
    return str(texte).replace("'", "’") if isinstance(texte, str) else texte


def _rendre(md, texte: str, env: dict) -> str:
    return md.render(str(texte or ""), env)


def rendre(m: dict, tous: dict[str, dict]) -> dict:
    """Modèle complet prêt pour l'interface : Markdown rendu, sources résolues."""
    md = creer_moteur()
    refs = references()
    env: dict = {"references": refs, "glossaire": glossaire(), "url_glossaire": URL_GLOSSAIRE}
    sortie = {k: typo(v) for k, v in m.items() if k not in MARKDOWN}
    for champ in MARKDOWN:
        sortie[champ] = _rendre(md, m.get(champ, ""), env)
    sortie["limites"] = [md.renderInline(str(x), env) for x in m.get("limites") or []]
    exp = {k: typo(v) for k, v in (m.get("experience") or {}).items()}
    if exp.get("consigne"):
        exp["consigne"] = _rendre(md, exp["consigne"], env)
    sortie["experience"] = exp
    ill = dict(m.get("illustration") or {})
    if ill.get("legende"):
        ill["legende_html"] = md.renderInline(str(ill["legende"]), env)
    sortie["illustration"] = ill
    sortie["associes"] = [{**a, "relation": typo(a.get("relation", "")), "titre": typo(tous[a["id"]]["titre"])}
                          for a in _associes(m) if a["id"] in tous]
    cles = list(dict.fromkeys([*(m.get("sources") or []), *env.get("citees", [])]))
    cles = [k for k in cles if k in refs]
    cles.sort(key=lambda k: (normaliser(etiquette_auteurs(refs[k])), str(refs[k].get("annee"))))
    sortie["sources"] = [{"cle": k, "html": format_reference(k, refs[k])} for k in cles]
    sortie["famille_libelle"] = FAMILLES.get(m.get("famille"), "")
    sortie["termes"] = sorted(env.get("termes", set()))
    return sortie


def resume(m: dict) -> dict:
    return {
        "id": m["id"], "titre": typo(m.get("titre")), "famille": m.get("famille"),
        "famille_libelle": FAMILLES.get(m.get("famille"), ""), "accroche": typo(m.get("accroche", "")),
        "vedette": bool(m.get("vedette")), "niveau_experience": (m.get("experience") or {}).get("niveau", "simple"),
    }


def carte(modeles: dict[str, dict]) -> dict:
    noeuds = [resume(m) for m in modeles.values()]
    vus, liens = set(), []
    for m in modeles.values():
        for a in _associes(m):
            if a["id"] not in modeles:
                continue
            cle = tuple(sorted((m["id"], a["id"])))
            if cle in vus:
                continue
            vus.add(cle)
            liens.append({"source": m["id"], "cible": a["id"], "relation": a.get("relation", "")})
    return {"noeuds": noeuds, "liens": liens, "familles": FAMILLES}


def texte_brut(fragment: str) -> str:
    return html_mod.unescape(re.sub(r"<[^>]+>", " ", fragment))
