"""Santé du service, inventaire des modules, données locales, assistance (désactivée)."""

from __future__ import annotations

import json
import os
from datetime import datetime

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from decision_lab import __version__, config
from decision_lab.ia import assistant
from decision_lab.stockage import entrepot

routeur = APIRouter(prefix="/api/systeme", tags=["système"])


@routeur.get("/sante")
def sante() -> dict:
    # Le PID permet à ./dl de vérifier qu'il arrête bien le serveur qu'il a lancé.
    return {"etat": "ok", "version": __version__, "ia_activee": config.IA_ACTIVEE, "pid": os.getpid()}


@routeur.get("/modules")
def modules() -> list[dict]:
    """Liste les modules d'interface déclarés par `web/modules/<id>/manifest.json`."""
    trouves = []
    for manifeste in sorted((config.WEB / "modules").glob("*/manifest.json")):
        try:
            donnees = json.loads(manifeste.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        donnees.setdefault("id", manifeste.parent.name)
        trouves.append(donnees)
    return sorted(trouves, key=lambda m: (m.get("ordre", 100), m["id"]))


@routeur.get("/limites")
def limites() -> dict:
    """Plafonds de calcul et de requête, pour que l'interface les affiche."""
    return {"max_tirages": config.MAX_TIRAGES, "max_processus": config.MAX_PROCESSUS,
            "max_requete_octets": config.MAX_REQUETE, "max_fils_calcul": config.MAX_FILS_CALCUL, "calibration_min": config.CALIBRATION_MIN}


@routeur.get("/performances")
def performances() -> dict:
    """Durées récentes des calculs déclarés lourds (aucune donnée de l'utilisateur)."""
    from decision_lab.calcul import mesures

    return {"calculs": mesures(), "fils_calcul": config.MAX_FILS_CALCUL}


@routeur.get("/donnees")
def donnees() -> dict:
    """Inventaire des données locales (aucun contenu)."""
    from decision_lab.stockage.sauvegarde import lister_sauvegardes

    s = lister_sauvegardes(entrepot().chemin.parent / "sauvegardes")
    return {"documents": entrepot().genres(), "sauvegardes": len(s),
            "derniere_sauvegarde": s[-1].name if s else None,
            "rappel": "Vos données restent sur cette machine, dans le répertoire donnees/."}


@routeur.post("/exemples")
async def exemples() -> dict:
    """Installe les exemples fictifs ; n'écrase jamais une donnée de l'utilisateur."""
    from decision_lab.stockage.exemples import installer_exemples

    return await run_in_threadpool(installer_exemples, entrepot())


@routeur.post("/sauvegarde")
async def sauvegarde() -> dict:
    from decision_lab.stockage.sauvegarde import sauvegarder

    chemin = await run_in_threadpool(sauvegarder, entrepot().chemin, None, "interface")
    return {"sauvegarde": chemin.name if chemin else None}


@routeur.get("/export")
def export() -> JSONResponse:
    """Export JSON lisible de toutes les données (téléchargement local)."""
    from decision_lab.stockage.sauvegarde import exporter

    nom = f"decision-lab-export-{datetime.now():%Y%m%d-%H%M%S}.json"
    return JSONResponse(exporter(entrepot()), headers={"content-disposition": f'attachment; filename="{nom}"'})


@routeur.get("/ia")
def ia() -> dict:
    a = assistant()
    return {"activee": a.disponible(), "assistant": a.nom,
            "garde_fous": ["Fonctionnement complet sans assistance.",
                           "Aucune donnée transmise sans action explicite et consentement pour chaque demande.",
                           "Aperçu exact de ce qui serait transmis avant tout envoi."]}


@routeur.post("/ia/proposer")
def ia_proposer() -> dict:
    raise HTTPException(503, "Assistance par IA désactivée : aucune donnée n'a été transmise.")


@routeur.get("/accueil")
def accueil(jours: int = 14, limite: int = 5) -> dict:
    """Ce que l'accueil propose de reprendre : dossiers récents, réévaluations dues,
    prévisions dont l'échéance est passée sans issue notée. Ordre neutre : par date."""
    import datetime as dt

    from decision_lab.api.dossiers import lister as lister_dossiers
    from decision_lab.api.journal import a_reevaluer

    jours, limite = max(0, min(jours, 365)), max(1, min(limite, 50))
    today = dt.date.today().isoformat()
    previsions = []
    for d in entrepot().lister("journal"):
        c = d["contenu"]
        for p in c.get("previsions", []):
            if p.get("issue") is None and p.get("echeance") and p["echeance"] <= today:
                previsions.append({"entree": d["id"], "titre": c.get("titre"), "prevision": p["id"],
                                   "evenement": p.get("evenement"), "probabilite": p.get("probabilite"),
                                   "echeance": p["echeance"], "fictif": bool(c.get("fictif"))})
    previsions.sort(key=lambda x: x["echeance"])
    dossiers = lister_dossiers()
    return {
        "dossiers_recents": dossiers[:limite],
        "nb_dossiers": len(dossiers),
        "reevaluations": a_reevaluer(jours)[:limite],
        "previsions_a_resoudre": previsions[:limite],
        "nb_previsions_a_resoudre": len(previsions),
    }
