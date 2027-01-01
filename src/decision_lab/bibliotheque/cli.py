"""`uv run decision-lab-docs [--verifier] [--source DIR] [--sortie DIR]`."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from decision_lab import config

from .construire import construire


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="decision-lab-docs", description="Construit la bibliothèque HTML.")
    ap.add_argument("--source", type=Path, default=config.DOCS / "bibliotheque")
    ap.add_argument("--sortie", type=Path, default=config.DOCS / "site")
    ap.add_argument("--verifier", action="store_true",
                    help="échoue (code 1) sur lien interne cassé, référence ou terme inconnu, bloc inconnu")
    ap.add_argument("--silencieux", action="store_true")
    args = ap.parse_args(argv)
    b = construire(args.source, args.sortie)
    for p in b.problemes:
        if not args.silencieux or p.gravite == "erreur":
            print(p, file=sys.stderr)
    n_err = len(b.erreurs)
    print(f"bibliothèque : {len(b.pages)} pages, {len(b.references)} références, "
          f"{len(b.glossaire)} termes → {args.sortie} ({n_err} erreur(s), "
          f"{len(b.problemes) - n_err} avertissement(s))")
    if args.verifier and n_err:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
