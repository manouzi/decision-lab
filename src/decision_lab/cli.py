"""Point d'entrée `uv run decision-lab <commande>` (utilisé par ./dl).

Commandes : serve, save, restore, export, import, exemples, verifier.
Toutes opèrent sur `config.DONNEES` (variable DECISION_LAB_DONNEES).
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from decision_lab import config


def _entrepot():
    from decision_lab.stockage import Entrepot

    return Entrepot(config.BASE)


def _serve(args) -> int:
    import uvicorn

    os.umask(0o077)  # tout fichier créé par le serveur reste privé
    e = _entrepot()
    etat = e.controle_integrite()
    if etat != "ok":
        print(f"ATTENTION : contrôle d'intégrité de la base : {etat}. Restaurez une sauvegarde (./dl restore).",
              file=sys.stderr)
    if e.est_vide() and not args.sans_exemples:
        from decision_lab.stockage.exemples import installer_exemples

        b = installer_exemples(e)
        print(f"base neuve : {len(b['installes'])} exemple(s) fictif(s) installé(s)")
    e.fermer()
    # L'hôte n'est pas un paramètre : Decision Lab n'écoute jamais ailleurs qu'en local.
    uvicorn.run("decision_lab.app:app", host=config.HOTE, port=args.port, reload=args.recharger,
                server_header=False, proxy_headers=False, log_level="warning")
    return 0


def _save(args) -> int:
    from decision_lab.stockage.sauvegarde import sauvegarder

    chemin = sauvegarder(motif=args.motif)
    print(f"sauvegarde : {chemin}" if chemin else "aucune base à sauvegarder")
    return 0


def _restore(args) -> int:
    from decision_lab.stockage.sauvegarde import ErreurSauvegarde, lister_sauvegardes, restaurer, verifier_base

    if not args.fichier:
        liste = lister_sauvegardes()
        if not liste:
            print("aucune sauvegarde dans", config.SAUVEGARDES)
            return 1
        print("Sauvegardes disponibles (la plus récente en dernier) :")
        for p in liste:
            print(f"  {p.name}  ({p.stat().st_size // 1024} Kio)")
        print("Restaurer : ./dl restore <nom-ou-chemin>")
        return 0
    source = Path(args.fichier)
    if not source.exists():
        source = config.SAUVEGARDES / args.fichier
    try:
        info = verifier_base(source)
    except ErreurSauvegarde as err:
        print(f"refusé : {err}", file=sys.stderr)
        return 1
    print(f"Restaurer {source.name} ({info['documents']} documents) à la place de la base actuelle ?")
    print("L'état actuel sera d'abord sauvegardé (rien n'est supprimé).")
    if not args.oui:
        if not sys.stdin.isatty():
            print("confirmation requise : relancez avec --oui", file=sys.stderr)
            return 1
        if input("Tapez « oui » pour confirmer : ").strip().lower() != "oui":
            print("abandon")
            return 1
    r = restaurer(source)
    print(f"restauré depuis {r['restaure_depuis']}")
    print(f"état précédent sauvegardé : {r['sauvegarde_prealable']}")
    return 0


def _export(args) -> int:
    from datetime import datetime

    from decision_lab.stockage.sauvegarde import ecrire_export

    cible = Path(args.fichier) if args.fichier else (
        config.DONNEES / "exports" / f"decision-lab-export-{datetime.now():%Y%m%d-%H%M%S}.json")
    ecrire_export(_entrepot(), cible)
    print(f"export : {cible}")
    return 0


def _import(args) -> int:
    from decision_lab.stockage.sauvegarde import ErreurSauvegarde, importer, sauvegarder

    try:
        donnees = json.loads(Path(args.fichier).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as err:
        print(f"lecture impossible : {err}", file=sys.stderr)
        return 1
    prealable = sauvegarder(motif="avant-import")
    try:
        bilan = importer(_entrepot(), donnees, remplacer=args.remplacer)
    except ErreurSauvegarde as err:
        print(f"refusé : {err}", file=sys.stderr)
        return 1
    if prealable:
        print(f"état précédent sauvegardé : {prealable}")
    print(f"ajoutés {bilan['ajoutes']}, identiques {bilan['identiques']}, remplacés {bilan['remplaces']}, "
          f"historique +{bilan['historique_ajoute']}")
    if bilan["conflits"]:
        print(f"{len(bilan['conflits'])} conflit(s) laissé(s) en l'état (--remplacer pour importer "
              "comme nouvelle révision) :", ", ".join(bilan["conflits"][:20]))
    return 0


def _exemples(args) -> int:
    from decision_lab.stockage.exemples import installer_exemples

    b = installer_exemples(_entrepot())
    for cle in ("installes", "mis_a_jour", "inchanges", "preserves"):
        print(f"{cle.replace('_', ' ')} : {len(b[cle])}")
    for r in b["refuses"]:
        print(f"refusé : {r['fichier']} — {r['raison']}")
    return 0


def _verifier(args) -> int:
    e = _entrepot()
    etat = e.controle_integrite()
    print(f"base : {config.BASE}\nintégrité : {etat}\ndocuments : {e.genres()}")
    return 0 if etat == "ok" else 1


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="decision-lab")
    sous = p.add_subparsers(dest="commande", required=True)
    s = sous.add_parser("serve", help="démarre le serveur local (127.0.0.1)")
    s.add_argument("--port", type=int, default=config.PORT)
    s.add_argument("--recharger", action="store_true")
    s.add_argument("--sans-exemples", action="store_true")
    s.set_defaults(f=_serve)
    s = sous.add_parser("save", help="sauvegarde horodatée de la base")
    s.add_argument("--motif", default="")
    s.set_defaults(f=_save)
    s = sous.add_parser("restore", help="restaure une sauvegarde (après sauvegarde de l'état courant)")
    s.add_argument("fichier", nargs="?")
    s.add_argument("--oui", action="store_true", help="confirme sans question")
    s.set_defaults(f=_restore)
    s = sous.add_parser("export", help="export JSON lisible de toutes les données")
    s.add_argument("fichier", nargs="?")
    s.set_defaults(f=_export)
    s = sous.add_parser("import", help="importe un export JSON (fusion, après sauvegarde)")
    s.add_argument("fichier")
    s.add_argument("--remplacer", action="store_true")
    s.set_defaults(f=_import)
    sous.add_parser("exemples", help="installe les exemples fictifs").set_defaults(f=_exemples)
    sous.add_parser("verifier", help="contrôle d'intégrité de la base").set_defaults(f=_verifier)
    args = p.parse_args(argv)
    return args.f(args)


if __name__ == "__main__":
    sys.exit(main())
