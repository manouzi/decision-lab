"""`uv run python -m decision_lab.modeles [id…]` : vérifie les contenus des modèles mentaux."""

import sys

from decision_lab import modeles as mm

tous = mm.charger_brut()
cibles = sys.argv[1:]
erreurs = [e for e in mm.valider(tous) if not cibles or any(f"modèle {c} " in e for c in cibles)]
for e in erreurs:
    print(e)
for mid in cibles or tous:
    if mid in tous:
        mm.rendre(tous[mid], tous)  # le rendu Markdown doit passer
print(f"{len(tous)} modèles, {len(erreurs)} problème(s)")
sys.exit(1 if erreurs else 0)
