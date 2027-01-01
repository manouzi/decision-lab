"""Sauvegarde, restauration, export et import des données locales.

Règles (mandat §20 : « aucune suppression sans accord », « sauvegarde avant
toute modification importante ») :
- une sauvegarde est une copie cohérente de la base par l'API `backup` de SQLite
  (sûre même serveur en marche) ; droits 600 ;
- une restauration ou un import commence **toujours** par une sauvegarde de
  l'état courant, et ne supprime jamais un fichier de sauvegarde ;
- l'export est un JSON lisible (documents + historique), sans aucune donnée
  sur la machine ou l'utilisateur au-delà de ses propres documents.
"""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any

from decision_lab import __version__, config
from decision_lab.stockage import Entrepot, empreinte, maintenant, proteger

FORMAT_EXPORT = "decision-lab-export"
VERSION_EXPORT = 1


class ErreurSauvegarde(RuntimeError):
    pass


def _horodatage() -> str:
    return datetime.now().strftime("%Y%m%d-%H%M%S-%f")[:-3]


def sauvegarder(base: Path | None = None, dossier: Path | None = None, motif: str = "") -> Path | None:
    """Copie cohérente de la base ; renvoie le chemin, ou None s'il n'y a pas de base."""
    base = Path(base or config.BASE)
    dossier = Path(dossier) if dossier else base.parent / "sauvegardes"
    if not base.exists():
        return None
    dossier.mkdir(parents=True, exist_ok=True)
    proteger(dossier)
    suffixe = f"-{motif}" if motif else ""
    cible = dossier / f"decision-lab-{_horodatage()}{suffixe}.sqlite"
    src = sqlite3.connect(f"file:{base}?mode=ro", uri=True)
    dst = sqlite3.connect(str(cible))
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()
    proteger(cible)
    return cible


def lister_sauvegardes(dossier: Path | None = None) -> list[Path]:
    dossier = dossier or config.SAUVEGARDES
    return sorted(dossier.glob("decision-lab-*.sqlite")) if dossier.exists() else []


def verifier_base(chemin: Path) -> dict[str, Any]:
    """Vérifie qu'un fichier est une base Decision Lab lisible et intègre."""
    if not chemin.is_file():
        raise ErreurSauvegarde(f"fichier introuvable : {chemin}")
    try:
        c = sqlite3.connect(f"file:{chemin}?mode=ro", uri=True)
        try:
            etat = c.execute("PRAGMA integrity_check").fetchone()[0]
            tables = {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if not {"documents", "historique"} <= tables:
                raise ErreurSauvegarde("ce fichier n'est pas une base Decision Lab")
            n = c.execute("SELECT COUNT(*) FROM documents").fetchone()[0]
        finally:
            c.close()
    except sqlite3.DatabaseError as e:
        raise ErreurSauvegarde(f"base illisible : {e}") from e
    if etat != "ok":
        raise ErreurSauvegarde(f"base endommagée : {etat}")
    return {"documents": n, "integrite": etat}


def restaurer(source: Path, base: Path | None = None, dossier: Path | None = None) -> dict[str, Any]:
    """Remplace le contenu de la base par celui de `source`, après sauvegarde de l'état courant."""
    base = base or config.BASE
    info = verifier_base(source)
    prealable = sauvegarder(base, dossier, motif="avant-restauration")
    src = sqlite3.connect(f"file:{source}?mode=ro", uri=True)
    base.parent.mkdir(parents=True, exist_ok=True)
    dst = sqlite3.connect(str(base), timeout=10)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()
    proteger(base)
    return {"restaure_depuis": str(source), "sauvegarde_prealable": str(prealable) if prealable else None, **info}


def exporter(e: Entrepot) -> dict[str, Any]:
    donnees = e.tout()
    return {
        "format": FORMAT_EXPORT,
        "version": VERSION_EXPORT,
        "application": f"Decision Lab {__version__}",
        "exporte": maintenant(),
        "nb_documents": len(donnees["documents"]),
        **donnees,
    }


def ecrire_export(e: Entrepot, cible: Path) -> Path:
    cible.parent.mkdir(parents=True, exist_ok=True)
    cible.write_text(json.dumps(exporter(e), ensure_ascii=False, indent=2), encoding="utf-8")
    proteger(cible)
    return cible


def importer(e: Entrepot, donnees: dict[str, Any], remplacer: bool = False) -> dict[str, Any]:
    """Fusionne un export dans l'entrepôt.

    - document absent : inséré tel quel (dates et révision d'origine) ;
    - document identique : ignoré ;
    - document différent : ignoré et signalé (conflit), sauf `remplacer=True`,
      auquel cas le contenu importé devient une **nouvelle révision** (l'ancien
      reste dans l'historique : rien n'est perdu).
    L'appelant sauvegarde la base avant (voir `cli`).
    """
    if donnees.get("format") != FORMAT_EXPORT:
        raise ErreurSauvegarde("ce fichier n'est pas un export Decision Lab")
    if int(donnees.get("version", 0)) > VERSION_EXPORT:
        raise ErreurSauvegarde("export produit par une version plus récente : mettez Decision Lab à jour")
    bilan: dict[str, Any] = {"ajoutes": 0, "identiques": 0, "remplaces": 0, "conflits": [], "historique_ajoute": 0}
    for doc in donnees.get("documents", []):
        actuel = e.lire(doc["genre"], doc["id"])
        if actuel is None:
            e.inserer_brut(doc)
            bilan["ajoutes"] += 1
        elif empreinte(actuel["contenu"]) == empreinte(doc["contenu"]):
            bilan["identiques"] += 1
        elif remplacer:
            e.ecrire(doc["genre"], doc["contenu"], id=doc["id"])
            bilan["remplaces"] += 1
        else:
            bilan["conflits"].append(f"{doc['genre']}/{doc['id']}")
    for h in donnees.get("historique", []):
        if e.inserer_historique_brut(h):
            bilan["historique_ajoute"] += 1
    return bilan
