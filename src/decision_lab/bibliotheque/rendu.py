"""Moteur Markdown de la bibliothèque : markdown-it-py et ses extensions.

Syntaxe propre à Decision Lab (contrat §8) :
- blocs `::: directeur|apprenant|expert` (niveaux de lecture) ;
- blocs `::: fait|theorie|hypothese|interpretation` (statut du propos) ;
- `::: experience app:/modeles/cout-opportunite Titre`, `::: attention`,
  `::: exercice`, `::: correction` (repliée), `::: marge` (note en marge),
  `::: formule`, `::: figure Légende` ;
- citations `[@cle]`, `[@cle, p. 12]`, `[@a; @b]` résolues depuis references.yaml ;
- renvois au glossaire `[[Terme]]` ou `[[id|texte affiché]]` ;
- notes de bas de page `[^1]`, affichées en marge sur grand écran ;
- formules `$...$` et `$$...$$` (sous-ensemble de LaTeX, voir formules.py).

Un bloc imbriqué dans un autre utilise plus de deux-points pour l'extérieur :
`:::: apprenant` … `::: fait` … `:::` … `::::`.
"""

from __future__ import annotations

import html
import re
import unicodedata
from typing import Any

from markdown_it import MarkdownIt
from mdit_py_plugins.anchors import anchors_plugin
from mdit_py_plugins.container import container_plugin
from mdit_py_plugins.deflist import deflist_plugin
from mdit_py_plugins.dollarmath import dollarmath_plugin
from mdit_py_plugins.footnote import footnote_plugin

from . import formules
from .chapitres import AUTRES_BLOCS, NIVEAUX, STATUTS


def slug(texte: str) -> str:
    t = unicodedata.normalize("NFKD", texte)
    t = "".join(c for c in t if not unicodedata.combining(c)).lower()
    t = t.replace("’", "-").replace("'", "-")
    t = re.sub(r"[^a-z0-9]+", "-", t).strip("-")
    return t or "section"


def normaliser(texte: str) -> str:
    """Forme de comparaison : sans accents, minuscules, espaces simples."""
    t = unicodedata.normalize("NFKD", texte)
    t = "".join(c for c in t if not unicodedata.combining(c)).lower()
    t = t.replace("’", "'")
    return re.sub(r"\s+", " ", t).strip()


def e(texte: Any) -> str:
    return html.escape(str(texte), quote=True)


# --------------------------------------------------------------------- citations

_CLE = re.compile(r"^@([A-Za-z0-9][\w:-]*)\s*(?:,\s*(.+))?$")


def _analyser_citation(contenu: str) -> list[tuple[str, str]] | None:
    items = []
    for morceau in contenu.split(";"):
        m = _CLE.match(morceau.strip())
        if not m:
            return None
        items.append((m.group(1), (m.group(2) or "").strip()))
    return items or None


def _regle_citation(state, silent: bool) -> bool:
    src, pos = state.src, state.pos
    if not src.startswith("[@", pos):
        return False
    fin = src.find("]", pos)
    if fin < 0:
        return False
    items = _analyser_citation(src[pos + 1 : fin])
    if items is None:
        return False
    if not silent:
        tok = state.push("citation", "", 0)
        tok.meta = {"items": items}
    state.pos = fin + 1
    return True


def etiquette_auteurs(ref: dict) -> str:
    auteurs = ref.get("auteurs") or []
    if isinstance(auteurs, str):
        auteurs = [auteurs]
    noms = [a.split(",")[0].strip() for a in auteurs]
    if not noms:
        return ref.get("titre", "?")
    if len(noms) == 1:
        return noms[0]
    if len(noms) == 2:
        return f"{noms[0]} et {noms[1]}"
    return f"{noms[0]} et al."


def _rendre_citation(self, tokens, idx, options, env) -> str:
    refs = env.get("references", {})
    morceaux = []
    for cle, locus in tokens[idx].meta["items"]:
        ref = refs.get(cle)
        env.setdefault("citees", [])
        if cle not in env["citees"]:
            env["citees"].append(cle)
        if ref is None:
            env.setdefault("erreurs", []).append(f"référence inconnue : [@{cle}]")
            morceaux.append(f'<span class="citation-inconnue">{e(cle)} ?</span>')
            continue
        texte = f"{etiquette_auteurs(ref)}, {ref.get('annee', 's. d.')}"
        if locus:
            texte += f", {locus}"
        titre = e(f"{etiquette_auteurs(ref)} — {ref.get('titre', '')}")
        morceaux.append(f'<a href="#ref-{e(cle)}" title="{titre}">{e(texte)}</a>')
    return '<cite class="citation">(' + " ; ".join(morceaux) + ")</cite>"


# --------------------------------------------------------------------- glossaire

def _regle_glossaire(state, silent: bool) -> bool:
    src, pos = state.src, state.pos
    if not src.startswith("[[", pos):
        return False
    fin = src.find("]]", pos + 2)
    if fin < 0 or "\n" in src[pos:fin]:
        return False
    contenu = src[pos + 2 : fin].strip()
    if not contenu:
        return False
    cible, _, texte = contenu.partition("|")
    if not silent:
        tok = state.push("glossaire", "", 0)
        tok.meta = {"cible": cible.strip(), "texte": texte.strip() if texte else None}
    state.pos = fin + 2
    return True


def _rendre_glossaire(self, tokens, idx, options, env) -> str:
    meta = tokens[idx].meta
    glossaire = env.get("glossaire", {})
    entree = glossaire.get(meta["cible"]) or glossaire.get(normaliser(meta["cible"]))
    if entree is None:
        env.setdefault("erreurs", []).append(f"terme inconnu du glossaire : [[{meta['cible']}]]")
        return f'<span class="terme-inconnu">{e(meta["texte"] or meta["cible"])}</span>'
    env.setdefault("termes", set()).add(entree["id"])
    texte = meta["texte"]
    if texte is None:  # [[id]] : on affiche le terme, en minuscule initiale dans la phrase
        texte = meta["cible"]
        if texte == entree["id"]:
            t = str(entree["terme"])
            texte = t[0].lower() + t[1:] if len(t) > 1 and not t[1].isupper() else t
    url = env.get("url_glossaire", "") + "#g-" + entree["id"]
    return (f'<a class="terme" href="{e(url)}" data-def="{e(entree.get("definition_texte", ""))}">'
            f'{e(texte)}</a>')


# --------------------------------------------------------------------- blocs :::

def _info(tokens, idx, nom: str) -> str:
    return tokens[idx].info.strip()[len(nom):].strip()


def _bloc_niveau(nom: str):
    libelle, question = NIVEAUX[nom]

    def rendre(self, tokens, idx, options, env):
        if tokens[idx].nesting == 1:
            env.setdefault("niveaux", set()).add(nom)
            return (f'<section class="niveau niveau-{nom}" data-niveau="{nom}">'
                    f'<header class="niveau-entete"><span class="niveau-nom">{libelle}</span>'
                    f'<span class="niveau-question">{question}</span></header>\n')
        return "</section>\n"

    return rendre


def _bloc_statut(nom: str):
    libelle, sens = STATUTS[nom]

    def rendre(self, tokens, idx, options, env):
        if tokens[idx].nesting == 1:
            env.setdefault("statuts", set()).add(nom)
            precision = _info(tokens, idx, nom)
            suite = f' <span class="statut-precision">{e(precision)}</span>' if precision else ""
            return (f'<aside class="statut statut-{nom}" data-statut="{nom}">'
                    f'<div class="statut-etiquette" title="{e(sens)}">{libelle}{suite}</div>\n')
        return "</aside>\n"

    return rendre


def _rendre_experience(self, tokens, idx, options, env):
    pile = env.setdefault("_pile_exp", [])
    if tokens[idx].nesting == 1:
        info = _info(tokens, idx, "experience")
        cible, _, titre = info.partition(" ")
        cible = cible.strip()
        titre = titre.strip() or "Expérience interactive"
        pile.append(cible)
        env.setdefault("experiences", []).append({"cible": cible, "titre": titre})
        return (f'<aside class="bloc bloc-experience"><div class="bloc-etiquette">Expérience interactive</div>'
                f'<h4 class="bloc-titre">{e(titre)}</h4>\n')
    cible = pile.pop() if pile else ""
    lien = ""
    if cible:
        env.setdefault("liens_app", []).append(cible)
        chemin = cible[len("app:"):] if cible.startswith("app:") else cible
        chemin = "#/" + chemin.lstrip("#/")
        lien = (f'<p class="bloc-action"><a class="lien-app" data-app="{e(chemin)}" '
                f'href="{e(env.get("prefixe", ""))}../{e(chemin)}">Ouvrir l’expérience →</a></p>')
    return lien + "</aside>\n"


def _bloc_simple(nom: str, balise: str = "aside"):
    libelle = AUTRES_BLOCS[nom]

    def rendre(self, tokens, idx, options, env):
        if tokens[idx].nesting == 1:
            titre = _info(tokens, idx, nom)
            t = f" — {e(titre)}" if titre and nom != "figure" else ""
            return (f'<{balise} class="bloc bloc-{nom}"><div class="bloc-etiquette">{libelle}{t}</div>\n')
        return f"</{balise}>\n"

    return rendre


def _rendre_correction(self, tokens, idx, options, env):
    if tokens[idx].nesting == 1:
        titre = _info(tokens, idx, "correction") or "Voir la correction"
        return f'<details class="bloc bloc-correction"><summary>{e(titre)}</summary>\n'
    return "</details>\n"


def _rendre_marge(self, tokens, idx, options, env):
    if tokens[idx].nesting == 1:
        return '<aside class="marge">\n'
    return "</aside>\n"


def _rendre_formule(self, tokens, idx, options, env):
    if tokens[idx].nesting == 1:
        return '<div class="formule">\n'
    return "</div>\n"


def _rendre_figure(self, tokens, idx, options, env):
    pile = env.setdefault("_pile_fig", [])
    if tokens[idx].nesting == 1:
        pile.append(_info(tokens, idx, "figure"))
        return '<figure class="figure">\n'
    legende = pile.pop() if pile else ""
    fig = f"<figcaption>{e(legende)}</figcaption>" if legende else ""
    return fig + "</figure>\n"


# --------------------------------------------------------------------- typographie

_AVANT = re.compile(r"[ \u00a0]([;:!?»])")
_APRES = re.compile(r"«[ \u00a0]")


def _typographie_fr(state) -> None:
    """Espaces fines insécables avant ; : ! ? » et après « (texte seulement)."""
    for tok in state.tokens:
        if tok.type != "inline" or not tok.children:
            continue
        for enfant in tok.children:
            if enfant.type == "text":
                c = _AVANT.sub("\u202f\\1", enfant.content)
                enfant.content = _APRES.sub("«\u202f", c)


def creer_moteur() -> MarkdownIt:
    md = MarkdownIt("commonmark", {"html": True, "typographer": True})
    md.enable(["table", "strikethrough", "replacements", "smartquotes"])
    md.options["quotes"] = ["«\u202f", "\u202f»", "“", "”"]
    footnote_plugin(md)
    deflist_plugin(md)
    dollarmath_plugin(md, allow_space=False, allow_digits=False, renderer=formules.rendre)
    anchors_plugin(md, min_level=2, max_level=3, slug_func=slug, permalink=True,
                   permalinkSymbol="§", permalinkBefore=False)
    for nom in NIVEAUX:
        container_plugin(md, nom, render=_bloc_niveau(nom))
    for nom in STATUTS:
        container_plugin(md, nom, render=_bloc_statut(nom))
    container_plugin(md, "experience", render=_rendre_experience)
    container_plugin(md, "attention", render=_bloc_simple("attention"))
    container_plugin(md, "exercice", render=_bloc_simple("exercice", "section"))
    container_plugin(md, "correction", render=_rendre_correction)
    container_plugin(md, "marge", render=_rendre_marge)
    container_plugin(md, "formule", render=_rendre_formule)
    container_plugin(md, "figure", render=_rendre_figure)
    md.inline.ruler.before("link", "citation", _regle_citation)
    md.inline.ruler.before("link", "glossaire", _regle_glossaire)
    md.add_render_rule("citation", _rendre_citation)
    md.add_render_rule("glossaire", _rendre_glossaire)
    md.core.ruler.push("typographie_fr", _typographie_fr)
    return md
