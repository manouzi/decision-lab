"""Contrôle en ligne des DOI de references.yaml contre Crossref (titre et année).

Usage manuel, avec réseau :  uv run python -m decision_lab.bibliotheque.verifier_doi [cle ...]
Jamais appelé par les tests ni par `decision-lab-docs --verifier`, qui restent hors ligne.
Leçon d'origine : deux DOI « connus de mémoire » renvoyaient à d'autres articles.
"""

from __future__ import annotations

import difflib
import json
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

import yaml

from decision_lab.config import DOCS

API = "https://api.crossref.org/works/"
ENTETE = {"User-Agent": "decision-lab-verifier-doi/1.0"}


def _norme(t: str) -> str:
    t = unicodedata.normalize("NFKD", t or "").encode("ascii", "ignore").decode().lower()
    return " ".join("".join(c if c.isalnum() else " " for c in t).split())


def similarite(a: str, b: str) -> float:
    """Ressemblance des titres ; 1 si le titre principal (avant « : ») de l'un est contenu dans l'autre,
    car Crossref omet souvent le sous-titre, ou au contraire allonge le titre (textes anciens)."""
    na, nb = _norme(a), _norme(b)
    for x, y in ((a, nb), (b, na)):
        principal = _norme(x.split(":")[0])
        if len(principal) >= 12 and principal in y:
            return 1.0
    return difflib.SequenceMatcher(None, na, nb).ratio()


def interroger(doi: str) -> dict | None:
    url = API + urllib.parse.quote(doi, safe="/()<>;:.-_")
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=ENTETE), timeout=20) as r:
            return json.load(r)["message"]
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def annee(msg: dict) -> int | None:
    for champ in ("published-print", "published-online", "issued", "created"):
        parts = (msg.get(champ) or {}).get("date-parts") or [[None]]
        if parts[0] and parts[0][0]:
            return int(parts[0][0])
    return None


def verifier(refs: dict, cles: list[str] | None = None) -> list[str]:
    problemes = []
    for cle, ref in refs.items():
        if cles and cle not in cles:
            continue
        doi = ref.get("doi")
        if not doi:
            continue
        msg = interroger(str(doi))
        time.sleep(0.2)  # politesse envers l'API publique
        if msg is None:
            problemes.append(f"{cle} : DOI {doi} inconnu de Crossref")
            continue
        titre = " ".join(msg.get("title") or [""])
        s = similarite(ref.get("titre", ""), titre)
        a = annee(msg)
        ok = s >= 0.6 and (a is None or abs(a - int(ref.get("annee", a))) <= 1)
        print(f"{'ok ' if ok else '!! '} {cle:32} {s:.2f} {a} « {titre[:70]} »")
        if not ok:
            problemes.append(f"{cle} : DOI {doi} → « {titre} » ({a}), attendu « {ref.get('titre')} » ({ref.get('annee')})")
    return problemes


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    refs = yaml.safe_load((DOCS / "bibliotheque" / "references.yaml").read_text(encoding="utf-8"))
    problemes = verifier(refs, argv or None)
    for p in problemes:
        print("PROBLÈME", p)
    print(f"{len(problemes)} problème(s)")
    return 1 if problemes else 0


if __name__ == "__main__":
    raise SystemExit(main())
