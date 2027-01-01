"""Configuration locale. Aucune valeur secrète, aucun service distant.

Toutes les valeurs se règlent par variables d'environnement `DECISION_LAB_*`
(utile pour les essais : un répertoire de données et un port par coéquipier).
"""

from __future__ import annotations

import os
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
WEB = RACINE / "web"
DOCS = RACINE / "docs"
EXEMPLES = Path(os.environ.get("DECISION_LAB_EXEMPLES", RACINE / "exemples"))

# Données de l'utilisateur : jamais versionnées (voir .gitignore), jamais transmises.
DONNEES = Path(os.environ.get("DECISION_LAB_DONNEES", RACINE / "donnees"))
BASE = DONNEES / "decision-lab.sqlite"
SAUVEGARDES = DONNEES / "sauvegardes"

HOTE = "127.0.0.1"  # jamais d'écoute publique : valeur non configurable, à dessein
HOTES_AUTORISES = ["127.0.0.1", "localhost", "testserver"]  # en-tête Host (anti « DNS rebinding »)
PORT = int(os.environ.get("DECISION_LAB_PORT", "8420"))

# Taille maximale d'une requête entrante (octets). Une carte ou un journal
# volumineux tient largement dans 8 Mio ; au-delà, c'est une erreur ou un abus.
MAX_REQUETE = int(os.environ.get("DECISION_LAB_MAX_REQUETE", str(8 * 1024 * 1024)))

# Calcul : plafonds raisonnables, la machine est partagée avec d'autres projets.
MAX_PROCESSUS = int(os.environ.get("DECISION_LAB_MAX_PROCESSUS", "4"))
MAX_TIRAGES = int(os.environ.get("DECISION_LAB_MAX_TIRAGES", "200000"))
# Fils d'exécution réservés aux calculs lourds (hors boucle d'événements).
MAX_FILS_CALCUL = int(os.environ.get("DECISION_LAB_MAX_FILS_CALCUL", "2"))

# Journal : nombre minimal de prévisions résolues avant d'afficher une
# courbe de calibration (en dessous, le bruit domine tout signal).
CALIBRATION_MIN = int(os.environ.get("DECISION_LAB_CALIBRATION_MIN", "20"))

# Page /api/docs (Swagger de FastAPI) : désactivée, car elle charge ses scripts depuis un CDN.
# DECISION_LAB_API_DOCS=1 la rend disponible pour un développeur, en connaissance de cause.
API_DOCS = os.environ.get("DECISION_LAB_API_DOCS", "0") == "1"

# Assistance par IA : préparée, désactivée par défaut, jamais obligatoire.
IA_ACTIVEE = os.environ.get("DECISION_LAB_IA", "0") == "1"
