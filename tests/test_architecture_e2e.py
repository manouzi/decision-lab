"""Parcours de bout en bout dans un vrai navigateur (Playwright, Chromium local).

Lance le serveur sur un port libre avec un répertoire de données temporaire,
puis : accueil → création d'un dossier depuis une question → consignation d'une
décision avec une prévision → résultat → diagnostic → calibration.
Ignoré si Chromium n'est pas disponible. `DECISION_LAB_SANS_E2E=1` pour l'ignorer.
"""

from __future__ import annotations

import os
import socket
import subprocess
import sys
import time
import urllib.request

import pytest

pytestmark = pytest.mark.skipif(os.environ.get("DECISION_LAB_SANS_E2E") == "1", reason="désactivé")


def _port_libre() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


from contextlib import contextmanager


@contextmanager
def _serveur(donnees):
    port = _port_libre()
    env = {**os.environ, "DECISION_LAB_DONNEES": str(donnees), "DECISION_LAB_PORT": str(port)}
    p = subprocess.Popen([sys.executable, "-m", "decision_lab.cli", "serve", "--port", str(port), "--sans-exemples"],
                         env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    url = f"http://127.0.0.1:{port}"
    try:
        for _ in range(80):
            try:
                urllib.request.urlopen(url + "/api/systeme/sante", timeout=1)
                break
            except OSError:
                time.sleep(0.1)
        else:
            pytest.fail("le serveur n'a pas démarré : " + p.stdout.read().decode(errors="replace")[-2000:])
        yield url
    finally:
        p.terminate()
        p.wait(timeout=10)


@pytest.fixture(scope="module")
def serveur(tmp_path_factory):
    with _serveur(tmp_path_factory.mktemp("donnees")) as url:
        yield url


@pytest.fixture(scope="module")
def serveur_vide(tmp_path_factory):
    """Base neuve, sans exemples : le « premier usage »."""
    with _serveur(tmp_path_factory.mktemp("donnees-vide")) as url:
        yield url


@pytest.fixture(scope="module")
def navigateur():
    sync = pytest.importorskip("playwright.sync_api")
    with sync.sync_playwright() as pw:
        try:
            nav = pw.chromium.launch()
        except Exception as e:  # Chromium absent
            pytest.skip(f"Chromium indisponible : {e}")
        yield nav
        nav.close()


@pytest.fixture
def page(navigateur):
    """Page neuve (stockage du navigateur vide) pour chaque test."""
    contexte = navigateur.new_context(viewport={"width": 1280, "height": 900}, locale="fr-FR")
    pg = contexte.new_page()
    pg.set_default_timeout(15000)
    pg.erreurs = []
    pg.on("pageerror", lambda e: pg.erreurs.append(str(e)))
    pg.on("console", lambda m: pg.erreurs.append(m.text)
          if m.type == "error" and not m.text.startswith("Failed to load resource") else None)
    pg.on("response", lambda r: pg.erreurs.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    yield pg
    contexte.close()


def test_premier_usage(serveur_vide, page):
    """Base vide → accueil → exemples → dossier d'Inès → parcours, étape 5 → simulation → journal."""
    page.goto(serveur_vide + "/")
    page.wait_for_selector("#app *")
    assert page.evaluate("fetch('/api/dossiers').then(r => r.json())") == []

    # Installer les exemples depuis l'accueil (bouton de la section « Reprendre un dossier »).
    page.click("button:has-text('Installer les exemples fictifs')")
    page.wait_for_selector(".acc-dossiers li")  # l'accueil recharge ses données
    page.goto(serveur_vide + "/#/dossiers")
    page.wait_for_selector(".dossiers-liste-ed li")

    # Dossier d'Inès (exemples/parcours-temps/dossier-ines.json), puis son parcours guidé.
    page.click(".dossiers-liste-ed a[href='#/dossiers/ex-parcours-temps-dossier-ines']")
    page.wait_for_selector("h1:has-text('Inès')")
    page.locator(".dossiers-lentille", has_text="Carte du système").wait_for()  # lentilles liées
    page.click("text=Suivre le parcours guidé")

    # Parcours : étape 5, simulation.
    page.wait_for_selector(".pt-etapes")
    page.locator(".pt-etape").nth(4).click()
    page.click("text=Simuler douze mois")
    page.wait_for_selector(".pt-resultats tbody tr")  # tableau des résultats par stratégie

    # Journal : consigner la décision qui suit le parcours.
    page.goto(serveur_vide + "/#/journal/nouvelle")
    page.fill("#j-titre", "Répartition de mes dix heures")
    page.fill("#j-dec", "Deux projets à la fois, apprentissage ciblé")
    page.click("text=Consigner la décision")
    page.wait_for_selector("h2:has-text('Documenter le résultat')")
    assert not _erreurs_inattendues(page, serveur_vide), page.erreurs


# Routes appelées par l'interface mais pas encore livrées : tolérées tant qu'elles
# n'existent pas dans le schéma de l'API, signalées dès qu'elles existent.
def _erreurs_inattendues(page, url):
    """Toute erreur compte : plus aucune route attendue n'est tolérée (/api/carte/analyse est livrée)."""
    return page.erreurs


def test_parcours_dossier_et_journal(serveur, page):
    page.goto(serveur + "/")
    page.wait_for_selector("#app *")
    # Dossier créé à partir d'une simple question
    page.goto(serveur + "/#/dossiers")
    page.fill("#dossiers-question", "Faut-il que l'Atelier Ferrand ouvre le samedi ?")
    page.click("text=Ouvrir un dossier")
    page.wait_for_selector("h1:has-text('Atelier Ferrand')")
    id_dossier = page.url.rsplit("/", 1)[-1]
    page.click("text=Modifier le cadrage")
    page.fill("#dossiers-c-Horizon", "6 mois")
    page.click("text=Enregistrer")
    page.wait_for_selector("text=Enregistré")

    # Décision consignée depuis le dossier, avec une prévision chiffrée
    page.click(".dossiers-vides >> text=Journal des décisions")
    page.wait_for_selector("h1:has-text('Consigner une décision')")
    page.fill("#j-titre", "Ouvrir le samedi matin à l'essai")
    page.fill("#j-date", "2026-01-10")
    page.fill("#j-dec", "Essai de trois mois, le samedi matin seulement")
    page.click("text=+ ajouter une prévision")
    page.fill("input[aria-label='Événement']", "au moins 20 clients par samedi en moyenne")
    page.fill("input[aria-label='Probabilité en pour cent']", "70")
    page.click("text=Consigner la décision")
    page.wait_for_selector("h2:has-text('Documenter le résultat')")

    # Résultat observé, puis diagnostic
    page.fill("#o-desc", "Fréquentation moyenne de 14 clients.")
    page.check("input[name='i-p1'] >> nth=1")  # non survenu
    page.click("text=Enregistrer le résultat")
    page.wait_for_selector("h2:has-text('Prévision et réalité')")
    assert "0,490" in page.inner_text(".dl-panneau:has-text('Prévision et réalité')")  # (0,7 − 0)²
    page.check("input[name='q-resultat'] >> nth=2")
    page.check("input[name='q-meme_decision'] >> nth=0")
    page.check("input[name='q-erreur_raisonnement'] >> nth=1")
    page.check("input[name='q-element_ignore'] >> nth=1")
    page.wait_for_selector(".journal-pistes :text('Bonne décision, mauvais résultat')")
    page.click("text=Enregistrer le diagnostic")
    page.wait_for_selector("text=Enregistré.")

    # Le dossier montre l'entrée ; la calibration refuse de tracer une courbe sur 1 prévision
    page.goto(f"{serveur}/#/dossiers/{id_dossier}")
    page.wait_for_selector(".dossiers-lentille:has-text('Ouvrir le samedi matin')")
    page.goto(serveur + "/#/journal/calibration")
    page.wait_for_selector("text=La courbe apparaîtra")
    assert not page.erreurs, page.erreurs


def test_exercices_de_calibration(serveur_vide, page):
    """Une série « vrai ou faux » complète au clavier et à la souris, puis le bilan."""
    page.goto(serveur_vide + "/#/journal/exercices")
    page.click("text=Vrai ou faux seulement")
    for k in range(10):
        page.wait_for_selector(".journal-enonce")
        page.locator(".journal-pastille", has_text="Vrai").click()
        page.locator(".journal-pastille", has_text="70 %").click()
        page.click("text=Voir la correction" if k == 9 else "text=Question suivante")
    page.wait_for_selector(".journal-corrections li >> nth=9")
    assert "Source" in page.inner_text(".journal-corrections")
    page.click("text=Retour au bilan")
    page.wait_for_selector("#journal-bilan-ex")
    assert "70 %" in page.inner_text(".journal-scores")
    page.goto(serveur_vide + "/#/journal/calibration")
    page.wait_for_selector(".journal-scores, .dossiers-aide")
    assert not _erreurs_inattendues(page, serveur_vide), page.erreurs


def _creer_journal(page):
    page.wait_for_selector("h1:has-text('Consigner une décision')")
    page.fill("#j-titre", "Essai du tour des lentilles")
    page.fill("#j-date", "2026-12-01")
    page.fill("#j-dec", "Décision d'essai")
    page.click("text=Consigner la décision")


def _examiner(page):
    """Critique : la question du dossier est proposée ; on la reformule en affirmation, puis « Examiner »."""
    page.wait_for_selector(".ct-dossier a[href^='#/dossiers/']")
    page.fill("textarea[aria-label='Affirmation']", "Le samedi matin attirera au moins vingt clients.")
    page.click("button:has-text('Examiner')")


def _cliquer(libelle):
    return lambda page: page.click(f"button:has-text('{libelle}'), a:has-text('{libelle}')")


# (genre, nom de la lentille sur la page du dossier, geste de création dans le module).
# Toutes les lentilles sont conformes ; une régression future se marque xfail(strict=True) avec sa raison.
LENTILLES_TOUR = [
    pytest.param("carte", "Carte du système", _cliquer("Nouvelle carte"), id="carte"),
    pytest.param("decision", "Décision", _cliquer("Nouvelle décision pour ce dossier"), id="decision"),
    pytest.param("futurs", "Futurs simulés", _cliquer("Nouvelle exploration pour ce dossier"), id="futurs"),
    pytest.param("strategie", "Stratégie", _cliquer("Nouvelle stratégie pour ce dossier"), id="strategie"),
    pytest.param("critique", "Analyses critiques", _examiner, id="critique"),
    pytest.param("journal", "Journal des décisions", _creer_journal, id="journal"),
]


@pytest.mark.parametrize("genre, nom, creer", LENTILLES_TOUR)
def test_tour_des_lentilles(serveur_vide, page, genre, nom, creer):
    """Contrôle d'acceptation : depuis un dossier, « ouvrir » une lentille crée un document
    rattaché au dossier, et un lien de retour ramène au dossier."""
    import json as _json

    corps = _json.dumps({"question": f"Tour des lentilles : {nom} ?"}).encode()
    req = urllib.request.Request(serveur_vide + "/api/dossiers", corps,
                                 {"Content-Type": "application/json", "Origin": serveur_vide})
    id_dossier = _json.loads(urllib.request.urlopen(req).read())["id"]
    page.set_default_timeout(6000)
    page.goto(f"{serveur_vide}/#/dossiers/{id_dossier}")
    page.click(f".dossiers-vides a:has-text('{nom}')")
    creer(page)

    def rattaches():
        d = _json.loads(urllib.request.urlopen(f"{serveur_vide}/api/dossiers/{id_dossier}").read())
        return [x for x in d["lentilles"].get(genre, []) if not x.get("manquant")]
    for _ in range(30):
        if rattaches():
            break
        page.wait_for_timeout(100)
    assert rattaches(), f"aucun document « {genre} » rattaché au dossier"

    retour = page.locator(f'a[href="#/dossiers/{id_dossier}"]').first
    retour.wait_for()
    retour.click()
    page.wait_for_selector(f"h1:has-text('Tour des lentilles')")
    page.locator(".dossiers-lentille", has_text=nom).wait_for()  # la lentille apparaît désormais ouverte
    assert not page.erreurs, page.erreurs


def test_temps_de_reponse_des_api_principales(serveur):
    """Mesure indicative (machine partagée) : les API courantes répondent en moins de 300 ms."""
    for chemin in ("/api/systeme/sante", "/api/dossiers", "/api/journal", "/api/journal/calibration", "/api/journal/exercices/bilan",
                   "/api/systeme/modules"):
        urllib.request.urlopen(serveur + chemin).read()  # échauffement
        t = time.perf_counter()
        for _ in range(5):
            urllib.request.urlopen(serveur + chemin).read()
        moyenne = (time.perf_counter() - t) / 5
        assert moyenne < 0.3, f"{chemin} : {moyenne * 1000:.0f} ms"
