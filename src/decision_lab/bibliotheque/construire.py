"""Construction et vérification de la bibliothèque HTML.

Sources : docs/bibliotheque/<NN-slug>/*.md (+ references.yaml, parcours.yaml,
18-*/glossaire.yaml). Sortie : docs/site/ — pages statiques à liens relatifs,
lisibles servies en /bibliotheque/ comme ouvertes directement en file://.
"""

from __future__ import annotations

import html as html_mod
import json
import re
import shutil
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

from . import gabarits, modeles_pages
from .chapitres import BLOCS_CONNUS, CHAPITRES, PAR_NUMERO, Chapitre
from .rendu import creer_moteur, normaliser

STATIQUE = Path(__file__).parent / "statique"
DUREES = (5, 15, 60)
_DOSSIER = re.compile(r"^(\d{2})-[a-z0-9-]+$")
_BLOC = re.compile(r"^\s*:{3,}\s*([^\s:]+)")
_BALISE = re.compile(r"<[^>]+>")


@dataclass
class Probleme:
    gravite: str  # "erreur" | "avertissement"
    lieu: str
    message: str

    def __str__(self) -> str:
        return f"[{self.gravite}] {self.lieu} : {self.message}"


@dataclass
class Page:
    id: str
    chapitre: Chapitre
    dossier: str
    nom: str
    source: Path
    meta: dict
    corps: str
    tokens: list = field(default_factory=list)
    env: dict = field(default_factory=dict)
    html: str = ""
    ids: set = field(default_factory=set)
    toc: list = field(default_factory=list)

    @property
    def url(self) -> str:
        return f"{self.dossier}/{self.nom}.html"

    @property
    def titre(self) -> str:
        return str(self.meta.get("titre") or self.nom)


@dataclass
class Bibliotheque:
    source: Path
    sortie: Path
    problemes: list[Probleme] = field(default_factory=list)
    dossiers: dict[int, str] = field(default_factory=dict)
    pages: dict[str, Page] = field(default_factory=dict)
    intros: dict[int, Page] = field(default_factory=dict)
    references: dict[str, dict] = field(default_factory=dict)
    glossaire: list[dict] = field(default_factory=list)
    index_glossaire: dict[str, dict] = field(default_factory=dict)
    parcours: list[dict] = field(default_factory=list)

    # ------------------------------------------------------------- utilitaires
    def erreur(self, lieu: str, message: str) -> None:
        self.problemes.append(Probleme("erreur", lieu, message))

    def avertir(self, lieu: str, message: str) -> None:
        self.problemes.append(Probleme("avertissement", lieu, message))

    @property
    def erreurs(self) -> list[Probleme]:
        return [p for p in self.problemes if p.gravite == "erreur"]

    def dossier(self, numero: int) -> str:
        return self.dossiers.get(numero) or PAR_NUMERO[numero].slug

    def pages_du_chapitre(self, numero: int) -> list[Page]:
        ps = [p for p in self.pages.values() if p.chapitre.numero == numero]
        return sorted(ps, key=lambda p: (_ordre(p.meta), p.titre))

    def pages_ordonnees(self) -> list[Page]:
        return [p for c in CHAPITRES for p in self.pages_du_chapitre(c.numero)]

    # ------------------------------------------------------------- chargement
    def charger(self) -> None:
        self._charger_references()
        self._charger_dossiers()
        self._charger_glossaire()
        self._charger_pages()
        self._charger_parcours()

    def _lire_yaml(self, chemin: Path) -> Any:
        try:
            return yaml.safe_load(chemin.read_text(encoding="utf-8"))
        except yaml.YAMLError as exc:
            self.erreur(str(chemin.relative_to(self.source)), f"YAML illisible : {exc}")
            return None

    def _charger_references(self) -> None:
        chemin = self.source / "references.yaml"
        if not chemin.exists():
            self.avertir("references.yaml", "fichier absent : aucune citation possible")
            return
        donnees = self._lire_yaml(chemin) or {}
        if not isinstance(donnees, dict):
            self.erreur("references.yaml", "doit être un dictionnaire clé → référence")
            return
        for cle, ref in donnees.items():
            lieu = f"references.yaml:{cle}"
            if not isinstance(ref, dict):
                self.erreur(lieu, "entrée invalide")
                continue
            for champ in ("auteurs", "titre", "annee"):
                if not ref.get(champ):
                    self.erreur(lieu, f"champ obligatoire manquant : {champ}")
            if not any(ref.get(c) for c in ("doi", "isbn", "url", "editeur", "revue")):
                self.erreur(lieu, "aucun moyen de vérification (doi, isbn, url, editeur ou revue)")
            self.references[str(cle)] = ref

    def _charger_dossiers(self) -> None:
        if not self.source.exists():
            self.erreur(str(self.source), "dossier source introuvable")
            return
        for d in sorted(p for p in self.source.iterdir() if p.is_dir()):
            m = _DOSSIER.match(d.name)
            if not m:
                if not d.name.startswith((".", "_")):
                    self.avertir(d.name, "dossier ignoré (attendu : NN-slug)")
                continue
            n = int(m.group(1))
            if n not in PAR_NUMERO:
                self.erreur(d.name, f"numéro de chapitre inconnu : {n:02d}")
            elif n in self.dossiers:
                self.erreur(d.name, f"chapitre {n:02d} déjà fourni par {self.dossiers[n]}")
            else:
                self.dossiers[n] = d.name

    def _charger_glossaire(self) -> None:
        d = self.dossiers.get(18)
        chemin = self.source / d / "glossaire.yaml" if d else None
        if not chemin or not chemin.exists():
            return
        entrees = self._lire_yaml(chemin) or []
        if not isinstance(entrees, list):
            self.erreur("glossaire.yaml", "doit être une liste d'entrées")
            return
        for ent in entrees:
            if not isinstance(ent, dict) or not ent.get("id") or not ent.get("terme") or not ent.get("definition"):
                self.erreur("glossaire.yaml", f"entrée incomplète (id, terme, definition) : {ent!r}")
                continue
            if ent["id"] in self.index_glossaire:
                self.erreur("glossaire.yaml", f"identifiant en double : {ent['id']}")
                continue
            self.glossaire.append(ent)
            self.index_glossaire[ent["id"]] = ent
            for variante in [ent["terme"], *ent.get("variantes", [])]:
                self.index_glossaire.setdefault(normaliser(variante), ent)
        self.glossaire.sort(key=lambda g: normaliser(g["terme"]))

    def _charger_pages(self) -> None:
        for n, d in self.dossiers.items():
            base = self.source / d
            for sous in base.glob("*/**/*.md"):
                self.avertir(str(sous.relative_to(self.source)), "page dans un sous-dossier : ignorée")
            for f in sorted(base.glob("*.md")):
                lieu = str(f.relative_to(self.source))
                texte = f.read_text(encoding="utf-8")
                meta, corps = self._entete(lieu, texte)
                page = Page(f"{d}/{f.stem}", PAR_NUMERO[n], d, f.stem, f, meta, corps)
                if f.stem == "index":
                    self.intros[n] = page
                else:
                    self._verifier_entete(lieu, meta)
                    self.pages[page.id] = page
                for i, ligne in enumerate(corps.splitlines(), 1):
                    m = _BLOC.match(ligne)
                    if m and m.group(1) not in BLOCS_CONNUS:
                        self.erreur(lieu, f"bloc inconnu « ::: {m.group(1)} » (ligne {i} du corps)")
        self._charger_modeles()

    def _charger_modeles(self) -> None:
        """Chapitre 06 : une page par modèle mental de contenus/modeles/ (sauf page écrite à la main)."""
        d = self.dossier(6)
        for mid, meta, corps in modeles_pages.charger(self.source.parents[1] / "contenus" / "modeles"):
            pid = f"{d}/{mid}"
            if pid in self.pages:
                continue
            source = self.source / d / f"{mid}.md"  # chemin virtuel (liens relatifs, messages)
            self.pages[pid] = Page(pid, PAR_NUMERO[6], d, mid, source, meta, corps)
            self.dossiers.setdefault(6, d)

    def _entete(self, lieu: str, texte: str) -> tuple[dict, str]:
        if not texte.startswith("---"):
            self.erreur(lieu, "en-tête YAML absent (--- … ---)")
            return {}, texte
        fin = texte.find("\n---", 3)
        if fin < 0:
            self.erreur(lieu, "en-tête YAML non fermé")
            return {}, texte
        try:
            meta = yaml.safe_load(texte[3:fin]) or {}
        except yaml.YAMLError as exc:
            self.erreur(lieu, f"en-tête YAML illisible : {exc}")
            meta = {}
        reste = texte[fin + 4 :]
        return (meta if isinstance(meta, dict) else {}), reste.split("\n", 1)[1] if "\n" in reste else ""

    def _verifier_entete(self, lieu: str, meta: dict) -> None:
        if not meta.get("titre"):
            self.erreur(lieu, "en-tête : titre manquant")
        for champ in ("resume", "duree", "ordre", "auteur"):
            if meta.get(champ) in (None, ""):
                self.avertir(lieu, f"en-tête : {champ} manquant")
        if meta.get("duree") not in (None, *DUREES):
            self.avertir(lieu, f"en-tête : duree attendue 5, 15 ou 60 (lu : {meta.get('duree')})")

    def _charger_parcours(self) -> None:
        chemin = self.source / "parcours.yaml"
        if chemin.exists():
            donnees = self._lire_yaml(chemin) or []
            for pc in donnees if isinstance(donnees, list) else []:
                valides = []
                for pid in pc.get("pages", []):
                    if pid in self.pages:
                        valides.append(pid)
                    else:
                        self.erreur("parcours.yaml", f"page inconnue dans « {pc.get('titre')} » : {pid}")
                self.parcours.append({**pc, "pages": valides})
        if not self.parcours:  # repli : regroupement par durée déclarée
            for duree, titre in ((5, "Cinq minutes"), (15, "Quinze minutes"), (60, "Une heure")):
                ids = [p.id for p in self.pages_ordonnees() if p.meta.get("duree") == duree][:8]
                self.parcours.append({"id": f"p{duree}", "titre": titre, "duree": duree,
                                      "description": "", "pages": ids})

    # ------------------------------------------------------------- rendu
    def rendre(self) -> None:
        md = creer_moteur()
        url_glossaire = f"../{self.dossier(18)}/index.html"
        for g in self.glossaire:
            g["definition_html"] = md.renderInline(str(g["definition"]),
                                                   {"references": self.references,
                                                    "glossaire": self.index_glossaire, "url_glossaire": ""})
            g["definition_texte"] = html_mod.unescape(_BALISE.sub("", g["definition_html"]))
        toutes = [*self.pages.values(), *self.intros.values()]
        for page in toutes:
            page.env = {"references": self.references, "glossaire": self.index_glossaire,
                        "url_glossaire": url_glossaire, "prefixe": "../"}
            page.tokens = md.parse(page.corps, page.env)
            for t in page.tokens:
                if t.type == "heading_open" and t.attrGet("id"):
                    page.ids.add(t.attrGet("id"))
            page.ids |= {f"fn{i}" for i in range(1, 200)} | {f"fnref{i}" for i in range(1, 200)}
        for page in toutes:
            self._corriger_liens(page)
            page.toc = _sommaire(page.tokens)
            page.html = md.renderer.render(page.tokens, md.options, page.env)
            lieu = str(page.source.relative_to(self.source))
            for msg in page.env.get("erreurs", []):
                self.erreur(lieu, msg)
            if re.search(r"(^|>|\s):{3,}(\s|<|$)", _BALISE.sub(" ", re.sub(r"<(pre|code)[^>]*>.*?</\1>", "", page.html, flags=re.S))):
                self.erreur(lieu, "« ::: » resté dans le texte rendu : bloc mal fermé ou mal imbriqué")
        for g in self.glossaire:
            for v in g.get("voir", []) or []:
                if v not in self.index_glossaire:
                    self.erreur("glossaire.yaml", f"{g['id']} : renvoi « voir » inconnu : {v}")
            if g.get("page") and g["page"] not in self.pages:
                self.erreur("glossaire.yaml", f"{g['id']} : page inconnue : {g['page']}")
            for cle in g.get("references", []) or []:
                if cle not in self.references:
                    self.erreur("glossaire.yaml", f"{g['id']} : référence inconnue : {cle}")

    def _corriger_liens(self, page: Page) -> None:
        lieu = str(page.source.relative_to(self.source))
        for tok in page.tokens:
            for t in [tok, *(tok.children or [])]:
                attr = "href" if t.type == "link_open" else "src" if t.type == "image" else None
                if not attr or t.attrGet(attr) is None:
                    continue
                if t.attrGet("class") == "header-anchor":
                    continue
                nouveau, probleme = self.resoudre(page, str(t.attrGet(attr)))
                if probleme:
                    self.erreur(lieu, probleme)
                if nouveau is not None:
                    t.attrSet(attr, nouveau)
                if attr == "href" and nouveau and nouveau.startswith(("http://", "https://")):
                    t.attrSet("class", "externe")
                    t.attrSet("rel", "noopener")
                if attr == "href" and str(t.attrGet(attr)).startswith("../../#/"):
                    t.attrSet("class", "lien-app")
                    t.attrSet("data-app", str(t.attrGet(attr))[6:])

    def resoudre(self, page: Page, href: str) -> tuple[str | None, str | None]:
        """Renvoie (href réécrit, problème éventuel)."""
        if re.match(r"^(https?:|mailto:)", href):
            return None, None
        if href.startswith("app:"):
            chemin = "#/" + href[4:].lstrip("/#")
            page.env.setdefault("liens_app", []).append(chemin)
            return "../../" + chemin, None
        if href.startswith("#"):
            if href[1:] and href[1:] not in page.ids and not href.startswith(("#ref-", "#g-")):
                return None, f"ancre introuvable : {href}"
            return None, None
        if href.startswith("/") or re.match(r"^[a-z]+:", href):
            return None, f"lien non relatif (ne s'ouvre pas en file://) : {href}"
        chemin, _, ancre = href.partition("#")
        cible = (page.source.parent / chemin).resolve()
        try:
            rel = cible.relative_to(self.source.resolve())
        except ValueError:
            return None, f"lien hors de la bibliothèque : {href}"
        if chemin.endswith("/") or cible.is_dir():
            parties = rel.parts
            if len(parties) == 1 and _DOSSIER.match(parties[0]):
                return f"../{parties[0]}/index.html" + (f"#{ancre}" if ancre else ""), None
            return None, f"dossier cible inconnu : {href}"
        if cible.suffix == ".md":
            pid = "/".join(rel.with_suffix("").parts)
            cible_page = self.pages.get(pid) or next(
                (p for p in self.intros.values() if p.id == pid), None)
            if cible_page is None:
                return None, f"lien cassé : {href}"
            if ancre and ancre not in cible_page.ids:
                return None, f"ancre introuvable : {href}"
            return f"../{cible_page.url}" + (f"#{ancre}" if ancre else ""), None
        if not cible.exists():
            return None, f"fichier introuvable : {href}"
        return None, None

    # ------------------------------------------------------------- écriture
    def ecrire(self) -> None:
        s = self.sortie
        marque = s / ".bibliotheque-decision-lab"
        if s.exists() and any(s.iterdir()):
            if not marque.exists():
                raise SystemExit(f"{s} n'est pas vide et ne vient pas du générateur : rien n'est effacé.")
            for enfant in s.iterdir():
                shutil.rmtree(enfant) if enfant.is_dir() else enfant.unlink()
        s.mkdir(parents=True, exist_ok=True)
        marque.write_text("Dossier produit par decision-lab-docs ; il est effacé à chaque construction.\n")
        self._copier_statiques()
        g = gabarits.Gabarit(self)
        (s / "index.html").write_text(g.accueil(), encoding="utf-8")
        (s / "references.html").write_text(g.page_references(), encoding="utf-8")
        for c in CHAPITRES:
            d = s / self.dossier(c.numero)
            d.mkdir(exist_ok=True)
            (d / "index.html").write_text(g.chapitre(c), encoding="utf-8")
        ordre = self.pages_ordonnees()
        for i, page in enumerate(ordre):
            prec = ordre[i - 1] if i > 0 else None
            suiv = ordre[i + 1] if i + 1 < len(ordre) else None
            (s / page.url).write_text(g.page(page, prec, suiv), encoding="utf-8")
        index = json.dumps(g.index_recherche(), ensure_ascii=False, separators=(",", ":"))
        (s / "recherche.js").write_text(f"window.INDEX_RECHERCHE={index};\n", encoding="utf-8")

    def _copier_statiques(self) -> None:
        cible = self.sortie / "_statique"
        shutil.copytree(STATIQUE, cible)
        design = self.source.parents[1] / "web" / "design"
        if (design / "jetons.css").exists():
            css = (design / "jetons.css").read_text(encoding="utf-8")
            css = css.replace("/web/design/", "./")
            (cible / "jetons.css").write_text(css, encoding="utf-8")
        else:
            (cible / "jetons.css").write_text("/* jetons du design system absents */\n", encoding="utf-8")
        if (design / "polices.css").exists():
            shutil.copy2(design / "polices.css", cible / "polices.css")
        if (design / "polices").is_dir():
            shutil.copytree(design / "polices", cible / "polices")
        # Fichiers joints (images, SVG) des chapitres, au même chemin relatif.
        for d in self.dossiers.values():
            for f in (self.source / d).rglob("*"):
                if f.is_file() and f.suffix.lower() not in {".md", ".yaml", ".yml"}:
                    dest = self.sortie / f.relative_to(self.source)
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(f, dest)

    def experiences(self) -> list[dict]:
        vues = []
        for p in self.pages_ordonnees():
            for x in p.env.get("experiences", []):
                vues.append({**x, "page": p})
        return vues


def _ordre(meta: dict) -> float:
    try:
        return float(meta.get("ordre", 999))
    except (TypeError, ValueError):
        return 999.0


def _sommaire(tokens) -> list[tuple[int, str, str]]:
    toc = []
    for i, t in enumerate(tokens):
        if t.type == "heading_open" and t.tag in ("h2", "h3") and t.attrGet("id"):
            texte = "".join(c.content for c in (tokens[i + 1].children or [])
                            if c.type in ("text", "code_inline"))
            toc.append((int(t.tag[1]), str(t.attrGet("id")), texte.strip()))
    return toc


def construire(source: Path, sortie: Path, ecrire: bool = True) -> Bibliotheque:
    b = Bibliotheque(source=source, sortie=sortie)
    b.charger()
    b.rendre()
    if ecrire:
        b.ecrire()
    return b
