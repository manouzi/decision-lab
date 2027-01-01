"""Gabarits HTML de la bibliothèque (pages statiques, liens relatifs)."""

from __future__ import annotations

import html as html_mod
import re
from collections import defaultdict
from typing import TYPE_CHECKING

from .chapitres import CHAPITRES, NIVEAUX, STATUTS, Chapitre
from .rendu import e, etiquette_auteurs, normaliser

if TYPE_CHECKING:
    from .construire import Bibliotheque, Page

_BALISE = re.compile(r"<[^>]+>")
_H2 = re.compile(r"<h2 id=\"([^\"]+)\">(.*?)</h2>", re.S)

LIBELLES_DUREE = {5: "5 min", 15: "15 min", 60: "1 h"}
ROLES = {
    "pédagogie": "Pédagogie", "pedagogie": "Pédagogie", "décision": "Décision", "decision": "Décision",
    "modélisation": "Modélisation", "modelisation": "Modélisation", "architecture": "Architecture",
    "direction artistique": "Direction artistique", "direction-artistique": "Direction artistique",
    "directeur": "Directeur",
}


def t(texte) -> str:
    """Échappe et applique l'apostrophe typographique."""
    return e(str(texte).replace("'", "’"))


def texte_brut(fragment: str) -> str:
    return re.sub(r"\s+", " ", html_mod.unescape(_BALISE.sub(" ", fragment))).strip()


def duree(meta: dict) -> str:
    return LIBELLES_DUREE.get(meta.get("duree"), f"{meta['duree']} min" if meta.get("duree") else "")


def role(meta: dict) -> str:
    a = str(meta.get("auteur", "")).strip()
    return ROLES.get(a.lower(), a)


def format_reference(cle: str, ref: dict) -> str:
    auteurs = ref.get("auteurs") or []
    if isinstance(auteurs, str):
        auteurs = [auteurs]
    if len(auteurs) > 1:
        noms = ", ".join(auteurs[:-1]) + " et " + auteurs[-1]
    else:
        noms = "".join(auteurs)
    morceaux = [f'<span class="ref-auteurs">{t(noms)}</span> ({t(ref.get("annee", "s. d."))}).']
    typ = ref.get("type", "livre")
    if typ in ("article", "chapitre"):
        morceaux.append(f'{t(ref.get("titre"))}.')
        if ref.get("revue"):
            r = f'<i>{t(ref["revue"])}</i>'
            if ref.get("volume"):
                r += f", {t(ref['volume'])}"
                if ref.get("numero"):
                    r += f"({t(ref['numero'])})"
            if ref.get("pages"):
                r += f", {t(ref['pages'])}"
            morceaux.append(r + ".")
        if ref.get("ouvrage"):
            morceaux.append(f'Dans <i>{t(ref["ouvrage"])}</i>.')
    else:
        morceaux.append(f'<i>{t(ref.get("titre"))}</i>.')
    if ref.get("editeur"):
        morceaux.append(f'{t(ref["editeur"])}.')
    if ref.get("doi"):
        doi = str(ref["doi"])
        morceaux.append(f'<a class="externe" rel="noopener" href="https://doi.org/{e(doi)}">doi:{e(doi)}</a>')
    if ref.get("isbn"):
        morceaux.append(f'<span class="ref-isbn">ISBN {e(ref["isbn"])}</span>')
    if ref.get("url"):
        morceaux.append(f'<a class="externe" rel="noopener" href="{e(ref["url"])}">{e(ref["url"])}</a>')
    if ref.get("note"):
        morceaux.append(f'<span class="ref-note">{t(ref["note"])}</span>')
    return " ".join(morceaux)


class Gabarit:
    def __init__(self, b: Bibliotheque):
        self.b = b

    # ------------------------------------------------------------ squelette
    def coquille(self, titre: str, corps: str, prefixe: str, classe: str = "", rail: str = "") -> str:
        p = prefixe
        niveaux = "".join(
            f'<button type="button" data-choix="{k}" title="{t(v[1])}">{v[0]}</button>'
            for k, v in NIVEAUX.items())
        return f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{t(titre)} — Bibliothèque Decision Lab</title>
<link rel="stylesheet" href="{p}_statique/jetons.css">
<link rel="stylesheet" href="{p}_statique/biblio.css">
<script>document.documentElement.dataset.niveau=(function(){{try{{var q=new URLSearchParams(location.search).get("niveau");if(q)localStorage.setItem("dl-niveau",q);return localStorage.getItem("dl-niveau")||"tous"}}catch(x){{return"tous"}}}})();try{{if(localStorage.getItem("dl-theme")==="sombre")document.documentElement.dataset.theme="sombre"}}catch(x){{}}</script>
</head>
<body class="{classe}" data-prefixe="{p}">
<a class="evitement" href="#contenu">Aller au contenu</a>
<header class="barre">
  <a class="marque" href="{p}index.html"><span class="marque-sigle">DL</span><span class="marque-nom">Bibliothèque</span></a>
  <div class="recherche" role="search">
    <input id="recherche" type="search" placeholder="Rechercher  ( / )" autocomplete="off" aria-label="Rechercher dans la bibliothèque">
    <div id="resultats" class="resultats" hidden></div>
  </div>
  <div class="selecteur-niveau" role="group" aria-label="Niveau de lecture">
    <span class="selecteur-titre">Lire en</span>
    <button type="button" data-choix="tous" title="Tous les niveaux">Tous</button>{niveaux}
  </div>
  <a class="vers-app lien-app" data-app="#/" href="{p}../">Laboratoire ↗</a>
</header>
<div class="cadre">
{rail}
<main id="contenu">
{corps}
</main>
</div>
<footer class="pied">
  <p>Bibliothèque de Decision Lab — générée localement, sans service extérieur.
  <a href="{p}references.html">Toutes les sources</a> · <a href="{p}{self.b.dossier(18)}/index.html">Glossaire</a> · <a href="{p}{self.b.dossier(16)}/index.html">Expériences</a></p>
  <p class="pied-legende">{self.legende_statuts()}</p>
</footer>
<script src="{p}_statique/biblio.js"></script>
</body>
</html>
"""

    def legende_statuts(self) -> str:
        return " ".join(f'<span class="pastille pastille-{k}" title="{t(v[1])}">{v[0]}</span>'
                        for k, v in STATUTS.items())

    def puces_niveaux(self, niveaux: set) -> str:
        if not niveaux:
            return ""
        return "".join(f'<button type="button" class="puce-niveau puce-{k}" data-choix="{k}">{NIVEAUX[k][0]}</button>'
                       for k in NIVEAUX if k in niveaux)

    # ------------------------------------------------------------ accueil
    def accueil(self) -> str:
        b = self.b
        cartes = []
        for pc in b.parcours:
            items = "".join(
                f'<li><a href="{b.pages[pid].url}">{t(b.pages[pid].titre)}</a>'
                f'<span class="meta">{duree(b.pages[pid].meta)}</span></li>'
                for pid in pc["pages"]) or '<li class="vide">En préparation.</li>'
            cartes.append(f"""<section class="parcours">
  <div class="parcours-duree">{t(pc.get("titre", ""))}</div>
  <p>{t(pc.get("description", ""))}</p>
  <ol>{items}</ol>
</section>""")
        chapitres = []
        for c in CHAPITRES:
            n = len(b.pages_du_chapitre(c.numero))
            etat = f"{n} page{'s' if n > 1 else ''}" if n else "en préparation"
            if c.numero == 18 and b.glossaire:
                n, etat = len(b.glossaire), f"{len(b.glossaire)} termes"
            elif c.numero == 16 and b.experiences():
                n = len(b.experiences())
                etat = f"{n} expérience{'s' if n > 1 else ''}"
            chapitres.append(f"""<li class="{'' if n else 'vide'}"><a href="{b.dossier(c.numero)}/index.html">
  <span class="ch-num">{c.nn}</span><span class="ch-titre">{t(c.titre)}</span>
  <span class="ch-desc">{t(c.description)}</span><span class="ch-etat">{etat}</span></a></li>""")
        niveaux = "".join(f'<li><button type="button" class="puce-niveau puce-{k}" data-choix="{k}">{v[0]}</button> {t(v[1])}</li>'
                          for k, v in NIVEAUX.items())
        statuts = "".join(f'<li><span class="pastille pastille-{k}">{v[0]}</span> {t(v[1])}</li>'
                          for k, v in STATUTS.items())
        corps = f"""<article class="accueil">
<header class="ouverture">
  <p class="surtitre">Decision Lab</p>
  <h1>La bibliothèque</h1>
  <p class="chapeau">Apprendre à penser plus clairement, comprendre les systèmes, représenter l’incertitude
  honnêtement. Chaque page se lit à trois profondeurs, et dit toujours ce qui est établi,
  ce qui est théorique, ce qui est supposé et ce qui est interprété.</p>
</header>
<section class="mode-emploi">
  <div><h2>Trois niveaux de lecture</h2><ul class="liste-niveaux">{niveaux}</ul>
  <p class="discret">Votre choix est mémorisé sur cet appareil. « Tous » affiche chaque niveau, étiqueté.</p></div>
  <div><h2>Le statut de chaque propos</h2><ul class="liste-statuts">{statuts}</ul></div>
</section>
<h2 class="section-titre">Parcours de lecture</h2>
<div class="grille-parcours">{''.join(cartes)}</div>
<h2 class="section-titre">Sommaire</h2>
<ol class="sommaire">{''.join(chapitres)}</ol>
</article>"""
        return self.coquille("Accueil", corps, "", "page-accueil")

    # ------------------------------------------------------------ chapitre
    def chapitre(self, c: Chapitre) -> str:
        b = self.b
        pages = b.pages_du_chapitre(c.numero)
        intro = b.intros.get(c.numero)
        lignes = "".join(f"""<li><a href="{p.nom}.html"><span class="pg-titre">{t(p.titre)}</span>
  <span class="pg-resume">{t(p.meta.get("resume", ""))}</span>
  <span class="meta">{duree(p.meta)}{' · ' + t(role(p.meta)) if p.meta.get('auteur') else ''}</span></a></li>"""
                         for p in pages)
        liste = f'<ol class="liste-pages">{lignes}</ol>' if pages else (
            '<p class="vide">Ce chapitre est en préparation : il sera écrit au fil de la construction du laboratoire.</p>'
            if c.numero not in (16, 18) else "")
        extra = ""
        if c.numero == 16:
            extra = self.index_experiences()
        elif c.numero == 18:
            extra = self.glossaire()
        corps = f"""<article class="chapitre">
<header class="ouverture">
  <p class="surtitre">Chapitre {c.nn}</p>
  <h1>{t(c.titre)}</h1>
  <p class="chapeau">{t(c.description)}</p>
</header>
{f'<div class="prose intro">{intro.html}</div>' if intro else ''}
{liste}
{extra}
</article>"""
        extra_rail = ""
        if c.numero == 18 and b.glossaire:
            # La colonne de gauche porte la navigation par lettre (sinon vide sur cette page).
            vues = list(dict.fromkeys(normaliser(g["terme"])[:1].upper() for g in b.glossaire))
            extra_rail = ('<nav class="alphabet alphabet-rail" aria-label="Lettres du glossaire"><p class="rail-titre">Lettres</p>'
                          + "".join(f'<a href="#lettre-{l}">{l}</a>' for l in vues) + "</nav>")
        return self.coquille(c.titre, corps, "../", f"page-chapitre ch-{c.nn}", self.rail(c, extra=extra_rail))

    def rail(self, c: Chapitre, courante: Page | None = None, toc: list | None = None, extra: str = "") -> str:
        b = self.b
        items = "".join(
            f'<li{" class=\"courante\" aria-current=\"page\"" if courante and p.id == courante.id else ""}>'
            f'<a href="../{p.url}">{t(p.titre)}</a></li>' for p in b.pages_du_chapitre(c.numero))
        sommaire = ""
        if toc:
            sommaire = '<nav class="toc" aria-label="Sur cette page"><p class="rail-titre">Sur cette page</p><ol>' + "".join(
                f'<li class="toc-{n}"><a href="#{e(i)}">{t(x)}</a></li>' for n, i, x in toc) + "</ol></nav>"
        return f"""<aside class="rail">
  <p class="rail-titre"><a href="../{b.dossier(c.numero)}/index.html">{c.nn} · {t(c.titre)}</a></p>
  {f'<ol class="rail-pages">{items}</ol>' if items else ''}
  {sommaire}{extra}
</aside>"""

    # ------------------------------------------------------------ page
    def page(self, p: Page, prec: Page | None, suiv: Page | None) -> str:
        c = p.chapitre
        biblio = ""
        citees = [k for k in p.env.get("citees", []) if k in self.b.references]
        if citees:
            citees.sort(key=lambda k: (normaliser(etiquette_auteurs(self.b.references[k])),
                                       str(self.b.references[k].get("annee"))))
            biblio = ('<section class="bibliographie"><h2 id="sources">Sources</h2><ol>' + "".join(
                f'<li id="ref-{e(k)}">{format_reference(k, self.b.references[k])}</li>' for k in citees)
                + "</ol></section>")
        termes = sorted(p.env.get("termes", set()))
        lies = ""
        if termes:
            lies = ('<section class="termes-lies"><h2 id="termes">Termes employés</h2><p>' + " · ".join(
                f'<a class="terme" href="../{self.b.dossier(18)}/index.html#g-{e(g)}">{t(self.b.index_glossaire[g]["terme"])}</a>'
                for g in termes) + "</p></section>")
        nav = '<nav class="suite">'
        if prec:
            nav += f'<a class="prec" href="../{prec.url}"><span>Précédent</span>{t(prec.titre)}</a>'
        if suiv:
            nav += f'<a class="suiv" href="../{suiv.url}"><span>Suivant</span>{t(suiv.titre)}</a>'
        nav += "</nav>"
        niveaux = p.env.get("niveaux", set())
        meta = " · ".join(x for x in (duree(p.meta) and f"Lecture {duree(p.meta)}", t(role(p.meta))) if x)
        avis_niveau = ('<p class="avis-niveau" hidden>Certaines sections sont masquées par le niveau choisi. '
                       '<button type="button" data-choix="tous">Tout afficher</button></p>') if niveaux else ""
        corps = f"""<article class="page" data-niveaux="{' '.join(sorted(niveaux))}">
<header class="ouverture">
  <p class="surtitre"><a href="../{self.b.dossier(c.numero)}/index.html">Chapitre {c.nn} · {t(c.titre)}</a></p>
  <h1>{t(p.titre)}</h1>
  {f'<p class="chapeau">{t(p.meta["resume"])}</p>' if p.meta.get("resume") else ''}
  <p class="meta-page">{meta}{' <span class="niveaux-dispo">' + self.puces_niveaux(niveaux) + '</span>' if niveaux else ''}</p>
</header>
{avis_niveau}
<div class="prose">
{p.html}
</div>
{lies}
{biblio}
{nav}
</article>"""
        return self.coquille(p.titre, corps, "../", f"page-lecture ch-{c.nn}", self.rail(c, p, p.toc))

    # ------------------------------------------------------------ références
    def page_references(self) -> str:
        b = self.b
        usages = defaultdict(list)
        for p in b.pages_ordonnees():
            for k in p.env.get("citees", []):
                usages[k].append(p)
        for g in b.glossaire:
            for k in g.get("references", []) or []:
                usages[k].append(None)
        cles = sorted(b.references, key=lambda k: (normaliser(etiquette_auteurs(b.references[k])),
                                                   str(b.references[k].get("annee"))))
        items = []
        for k in cles:
            pages = [p for p in usages.get(k, []) if p]
            ou = " · ".join(f'<a href="{p.url}">{t(p.titre)}</a>' for p in {q.id: q for q in pages}.values())
            items.append(f'<li id="ref-{e(k)}">{format_reference(k, b.references[k])}'
                         f'{f"<span class=ref-usages>Cité dans : {ou}</span>" if ou else ""}</li>')
        corps = f"""<article class="references">
<header class="ouverture"><p class="surtitre">Bibliothèque</p><h1>Toutes les sources</h1>
<p class="chapeau">Chaque source citée est vérifiable : auteurs, titre, année, et un DOI, un ISBN ou l’éditeur.
Aucune référence n’est inventée ; dans le doute, rien n’est cité.</p></header>
<ol class="bibliographie-complete">{''.join(items)}</ol>
</article>"""
        return self.coquille("Sources", corps, "", "page-references")

    # ------------------------------------------------------------ glossaire
    def glossaire(self) -> str:
        b = self.b
        if not b.glossaire:
            return '<p class="vide">Le glossaire est en préparation.</p>'
        usages = defaultdict(list)
        for p in b.pages_ordonnees():
            for g in p.env.get("termes", set()):
                usages[g].append(p)
        lettres = []
        blocs = []
        lettre = None
        for g in b.glossaire:
            l0 = normaliser(g["terme"])[:1].upper()
            if l0 != lettre:
                if lettre is not None:
                    blocs.append("</dl>")
                lettre = l0
                lettres.append(f'<a href="#lettre-{l0}">{l0}</a>')
                blocs.append(f'<h2 class="lettre" id="lettre-{l0}">{l0}</h2><dl class="glossaire">')
            voir = ", ".join(f'<a href="#g-{e(v)}">{t(b.index_glossaire[v]["terme"])}</a>'
                             for v in g.get("voir", []) or [] if v in b.index_glossaire)
            approfondir = ""
            if g.get("page") in b.pages:
                pg = b.pages[g["page"]]
                approfondir = f'<a href="../{pg.url}">Approfondir : {t(pg.titre)}</a>'
            modele = ""
            if g.get("modele"):
                chemin = f"#/modeles/{g['modele']}"
                modele = f'<a class="lien-app" data-app="{e(chemin)}" href="../../{e(chemin)}">Expérience ↗</a>'
            emplois = " · ".join(f'<a href="../{p.url}">{t(p.titre)}</a>' for p in usages.get(g["id"], []))
            details = [x for x in (
                f"<span>Voir aussi : {voir}</span>" if voir else "",
                approfondir, modele,
                f"<span>Employé dans : {emplois}</span>" if emplois else "") if x]
            blocs.append(f"""<div class="entree" id="g-{e(g['id'])}" data-terme="{e(normaliser(g['terme']))}">
<dt>{t(g['terme'])}</dt><dd>{g['definition_html']}
{f'<p class="entree-liens">{" · ".join(details)}</p>' if details else ''}</dd></div>""")
        blocs.append("</dl>")
        return f"""<div class="glossaire-outils">
<input type="search" id="filtre-glossaire" placeholder="Filtrer les {len(b.glossaire)} termes…" aria-label="Filtrer le glossaire">
<nav class="alphabet">{''.join(lettres)}</nav></div>
{''.join(blocs)}"""

    # ------------------------------------------------------------ expériences
    def index_experiences(self) -> str:
        xs = self.b.experiences()
        if not xs:
            return '<p class="vide">Les expériences apparaîtront ici dès que les pages en déclareront (bloc <code>::: experience</code>).</p>'
        items = []
        for x in xs:
            cible = x["cible"]
            chemin = "#/" + (cible[4:] if cible.startswith("app:") else cible).lstrip("/#")
            p = x["page"]
            items.append(f"""<li><span class="x-titre">{t(x['titre'])}</span>
<span class="x-liens"><a class="lien-app" data-app="{e(chemin)}" href="../../{e(chemin)}">Ouvrir ↗</a>
<a href="../{p.url}">Lire : {t(p.titre)}</a></span><span class="meta">{p.chapitre.nn} · {t(p.chapitre.titre)}</span></li>""")
        return f'<h2 class="section-titre">Index des expériences</h2><ol class="liste-experiences">{"".join(items)}</ol>'

    # ------------------------------------------------------------ recherche
    def index_recherche(self) -> list[dict]:
        b = self.b
        entrees = []
        for c in CHAPITRES:
            entrees.append({"t": c.titre, "s": "", "c": f"Chapitre {c.nn}", "u": f"{b.dossier(c.numero)}/index.html",
                            "x": c.description})
        for p in b.pages_ordonnees():
            ch = f"{p.chapitre.nn} · {p.chapitre.titre}"
            morceaux = _H2.split(p.html)
            entrees.append({"t": p.titre, "s": "", "c": ch, "u": p.url,
                            "x": (str(p.meta.get("resume", "")) + " " + texte_brut(morceaux[0]))[:1200]})
            for i in range(1, len(morceaux) - 1, 3):
                ident, titre, contenu = morceaux[i], texte_brut(morceaux[i + 1]).rstrip(" §"), morceaux[i + 2]
                entrees.append({"t": p.titre, "s": titre, "c": ch, "u": f"{p.url}#{ident}",
                                "x": texte_brut(contenu)[:1500]})
        for g in b.glossaire:
            entrees.append({"t": g["terme"], "s": "", "c": "Glossaire",
                            "u": f"{b.dossier(18)}/index.html#g-{g['id']}", "x": g["definition_texte"]})
        return entrees
