"""Générateur de la bibliothèque : construction, vérification des liens et des références."""

from __future__ import annotations

import re
import textwrap
from pathlib import Path

import pytest

from decision_lab import config
from decision_lab.bibliotheque import construire
from decision_lab.bibliotheque.cli import main as cli_main
from decision_lab.bibliotheque.formules import convertir
from decision_lab.bibliotheque.rendu import slug

REFS = """
k2011:
  auteurs: ["Kahneman, Daniel"]
  titre: "Thinking, Fast and Slow"
  annee: 2011
  editeur: Farrar, Straus and Giroux
"""
GLOSSAIRE = """
- id: cout
  terme: Coût d'opportunité
  definition: "Ce à quoi l'on renonce [@k2011]."
"""


def page(titre="Essai", corps="Texte.", duree=5):
    return f"---\ntitre: \"{titre}\"\nresume: \"r\"\nduree: {duree}\nordre: 1\nauteur: pédagogie\n---\n{corps}\n"


@pytest.fixture
def source(tmp_path):
    s = tmp_path / "src"
    (s / "01-reflechir").mkdir(parents=True)
    (s / "18-glossaire").mkdir()
    (s / "references.yaml").write_text(REFS, encoding="utf-8")
    (s / "18-glossaire" / "glossaire.yaml").write_text(GLOSSAIRE, encoding="utf-8")
    return s


def ecrire(source: Path, chemin: str, contenu: str) -> None:
    f = source / chemin
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(textwrap.dedent(contenu), encoding="utf-8")


def messages(b):
    return [p.message for p in b.erreurs]


def test_construction_complete(source, tmp_path):
    ecrire(source, "01-reflechir/a.md", page("Page A", textwrap.dedent("""
        ## Section un

        Voir [B](b.md#plus-loin), [[cout]] et [[Coût d'opportunité|le coût]] [@k2011, p. 3].

        ::: directeur
        Pour décider.
        :::

        :::: expert
        ::: hypothese
        Supposé.
        :::
        ::::

        ::: experience app:/modeles/cout Essayer
        Jouez.
        :::
        """)))
    ecrire(source, "01-reflechir/b.md", page("Page B", "## Plus loin\n\nRetour à [A](a.md)."))
    sortie = tmp_path / "site"
    b = construire(source, sortie)
    assert messages(b) == []
    html = (sortie / "01-reflechir" / "a.html").read_text(encoding="utf-8")
    assert 'href="../01-reflechir/b.html#plus-loin"' in html
    assert 'data-niveau="directeur"' in html and 'data-niveau="expert"' in html
    assert 'class="statut statut-hypothese"' in html
    assert "Kahneman, 2011, p. 3" in html and 'id="ref-k2011"' in html
    assert html.count('class="terme"') >= 2
    assert 'data-app="#/modeles/cout"' in html
    # liens relatifs uniquement : la bibliothèque doit s'ouvrir en file://
    assert not re.search(r'(href|src)="/(?!/)', html)
    # index de recherche, glossaire, expériences, sommaire
    assert "window.INDEX_RECHERCHE=" in (sortie / "recherche.js").read_text(encoding="utf-8")
    gl = (sortie / "18-glossaire" / "index.html").read_text(encoding="utf-8")
    assert 'id="g-cout"' in gl and "Page A" in gl  # rétrolien « employé dans »
    assert "Essayer" in (sortie / "16-experiences" / "index.html").read_text(encoding="utf-8")
    accueil = (sortie / "index.html").read_text(encoding="utf-8")
    assert accueil.count('class="ch-num"') == 17  # 01 à 16 et 18


@pytest.mark.parametrize("corps, attendu", [
    ("[cassé](absente.md)", "lien cassé"),
    ("[ancre](#inexistante)", "ancre introuvable"),
    ("[absolu](/web/x.html)", "non relatif"),
    ("Citation [@inconnue].", "référence inconnue"),
    ("Terme [[terme-absent]].", "terme inconnu"),
    ("::: inconnu\nx\n:::", "bloc inconnu"),
    (":::: apprenant\nx\n:::\n::::", "resté dans le texte"),
])
def test_verifier_detecte(source, tmp_path, corps, attendu):
    ecrire(source, "01-reflechir/a.md", page("A", corps))
    b = construire(source, tmp_path / "site", ecrire=False)
    assert any(attendu in m for m in messages(b)), messages(b)


def test_reference_sans_moyen_de_verification(source, tmp_path):
    (source / "references.yaml").write_text(REFS + "x:\n  auteurs: [A]\n  titre: T\n  annee: 2000\n", encoding="utf-8")
    b = construire(source, tmp_path / "site", ecrire=False)
    assert any("aucun moyen de vérification" in m for m in messages(b))


def test_cli_code_de_sortie(source, tmp_path):
    ecrire(source, "01-reflechir/a.md", page("A", "[cassé](nulle-part.md)"))
    args = ["--source", str(source), "--sortie", str(tmp_path / "site"), "--silencieux"]
    assert cli_main(args) == 0
    assert cli_main([*args, "--verifier"]) == 1


def test_sortie_etrangere_jamais_effacee(source, tmp_path):
    autre = tmp_path / "precieux"
    autre.mkdir()
    (autre / "garder.txt").write_text("x")
    with pytest.raises(SystemExit):
        construire(source, autre)
    assert (autre / "garder.txt").exists()


def test_slug_et_formules():
    assert slug("Coût d'opportunité : l'essentiel") == "cout-d-opportunite-l-essentiel"
    assert convertir(r"\theta_1") == "θ<sub>1</sub>"
    assert "m-frac" in convertir(r"\frac{a}{b}")


def test_bibliotheque_du_depot_est_valide(tmp_path):
    """La vraie bibliothèque se construit sans erreur (liens, références, glossaire)."""
    b = construire(config.DOCS / "bibliotheque", tmp_path / "site")
    assert [str(p) for p in b.erreurs] == []
    assert len(b.glossaire) >= 30


def test_chapitre_06_genere_depuis_les_modeles():
    from decision_lab.bibliotheque import construire
    from decision_lab.config import DOCS
    b = construire(DOCS / "bibliotheque", None, ecrire=False)
    pages = [p for p in b.pages.values() if p.chapitre.numero == 6]
    assert any(p.nom == "goodhart" for p in pages)
    assert not [x for x in b.problemes if x.gravite == "erreur"]
