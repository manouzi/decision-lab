"""Installation des exemples fictifs de `exemples/` dans la base locale.

Convention (docs/bibliotheque/13-architecture) :
- un fichier JSON = un document ;
- genre : forme explicite `{"genre": ..., "id": ..., "contenu": {...}}`, sinon
  préfixe du nom de fichier avant le premier « - » (`carte-ines.json` → `carte`) ;
- identifiant stable déduit du chemin : `exemples/parcours-temps/carte.json` →
  `ex-parcours-temps-carte`, ce qui permet aux exemples de se référencer ;
- `"fictif": true` obligatoire, sinon le fichier est refusé.

Garantie : un exemple n'écrase **jamais** une donnée de l'utilisateur. Un document
existant n'est mis à jour que s'il est resté exactement tel qu'installé
(empreinte identique) ; sinon il est laissé en l'état et signalé.
"""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path
from typing import Any

from decision_lab import config
from decision_lab.stockage import GENRE, IDENTIFIANT, Entrepot, empreinte


def _slug(texte: str) -> str:
    t = unicodedata.normalize("NFKD", texte).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def identifiant_exemple(relatif: Path) -> str:
    return ("ex-" + _slug(str(relatif.with_suffix(""))))[:64].rstrip("-")


def lire_exemple(fichier: Path, racine: Path) -> tuple[str, str, dict[str, Any]]:
    brut = json.loads(fichier.read_text(encoding="utf-8"))
    relatif = fichier.relative_to(racine)
    if isinstance(brut, dict) and "contenu" in brut and "genre" in brut:
        genre, id, contenu = brut["genre"], brut.get("id") or identifiant_exemple(relatif), brut["contenu"]
    else:
        genre, id, contenu = _slug(fichier.stem).split("-")[0], identifiant_exemple(relatif), brut
    if not isinstance(contenu, dict):
        raise ValueError("le contenu doit être un objet JSON")
    if not GENRE.match(genre) or not IDENTIFIANT.match(id):
        raise ValueError(f"genre ou identifiant invalide ({genre!r}, {id!r})")
    if contenu.get("fictif") is not True:
        raise ValueError('exemple refusé : "fictif": true manquant')
    return genre, id, contenu


def installer_exemples(e: Entrepot, racine: Path | None = None) -> dict[str, Any]:
    racine = racine or config.EXEMPLES
    bilan: dict[str, Any] = {"installes": [], "mis_a_jour": [], "inchanges": [], "preserves": [], "refuses": []}
    if not racine.exists():
        return bilan
    for fichier in sorted(racine.rglob("*.json")):
        nom = str(fichier.relative_to(racine))
        try:
            genre, id, contenu = lire_exemple(fichier, racine)
        except (ValueError, json.JSONDecodeError) as err:
            bilan["refuses"].append({"fichier": nom, "raison": str(err)})
            continue
        ref = f"{genre}/{id}"
        nouvelle = empreinte(contenu)
        actuel = e.lire(genre, id)
        if actuel is None:
            if e.historique(genre, id) and e.exemple_installe(genre, id):
                # L'utilisateur a supprimé cet exemple : on respecte ce choix.
                bilan["preserves"].append(ref)
                continue
            e.ecrire(genre, contenu, id=id)
            e.noter_exemple(genre, id, nom, nouvelle)
            bilan["installes"].append(ref)
            continue
        courante = empreinte(actuel["contenu"])
        if courante == nouvelle:
            bilan["inchanges"].append(ref)
        elif courante == e.exemple_installe(genre, id):
            e.ecrire(genre, contenu, id=id)  # version précédente conservée dans l'historique
            e.noter_exemple(genre, id, nom, nouvelle)
            bilan["mis_a_jour"].append(ref)
        else:
            bilan["preserves"].append(ref)  # modifié par l'utilisateur, ou document non-exemple
    return bilan
