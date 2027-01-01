"""Les dix-huit chapitres de la bibliothèque (mandat §14).

Un dossier `docs/bibliotheque/NN-slug/` est rattaché au chapitre NN quel que
soit son slug : le numéro fait foi, le titre vient d'ici.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Chapitre:
    numero: int
    slug: str  # slug conseillé
    titre: str
    description: str

    @property
    def nn(self) -> str:
        return f"{self.numero:02d}"


CHAPITRES: tuple[Chapitre, ...] = (
    Chapitre(1, "01-mieux-reflechir", "Apprendre à mieux réfléchir",
             "Qualité d'une décision et qualité d'un résultat, calibration, questions qui éclairent."),
    Chapitre(2, "02-systemes-complexes", "Comprendre les systèmes complexes",
             "Stocks, flux, boucles, délais : voir la structure qui produit les comportements."),
    Chapitre(3, "03-structurer-decision", "Structurer une décision",
             "Options, critères, contraintes et préférences : poser le problème avant de le résoudre."),
    Chapitre(4, "04-probabilites", "Comprendre les probabilités",
             "L'intuition des fréquences, des distributions et du conditionnement."),
    Chapitre(5, "05-incertitudes", "Comprendre les incertitudes",
             "Ce que l'on ne sait pas, ce que l'on ne peut pas savoir, et comment le représenter honnêtement."),
    Chapitre(6, "06-modeles-mentaux", "Explorer les modèles mentaux",
             "Des outils de pensée éprouvés, avec leurs forces, leurs pièges et leurs conditions d'usage."),
    Chapitre(7, "07-biais-cognitifs", "Comprendre les biais cognitifs",
             "Ce qui est établi, ce qui est discuté, et ce que l'on peut réellement y faire."),
    Chapitre(8, "08-simulations", "Comprendre les simulations",
             "Monte-Carlo, sensibilité, scénarios : ce qu'une simulation montre et ce qu'elle cache."),
    Chapitre(9, "09-long-terme", "Penser à long terme",
             "Horizons, réversibilité, effets composés et options : décider pour un futur incertain."),
    Chapitre(10, "10-strategie", "Construire une stratégie",
             "Diagnostic, politique directrice, actions cohérentes : de l'analyse à l'engagement."),
    Chapitre(11, "11-interactions-humaines", "Comprendre les interactions humaines",
             "Incitations, jeux, coopération et conflits : décider quand les autres décident aussi."),
    Chapitre(12, "12-limites-des-modeles", "Comprendre les limites des modèles",
             "Tout modèle est faux ; certains sont utiles. Comment savoir lequel, et jusqu'où."),
    Chapitre(13, "13-architecture", "Architecture de Decision Lab",
             "Comment le laboratoire est construit, et pourquoi de cette façon."),
    Chapitre(14, "14-journal-technique", "Journal des décisions techniques",
             "Les décisions d'architecture (ADR), leur contexte, leurs alternatives et leurs conséquences."),
    Chapitre(15, "15-musee-des-erreurs", "Musée des erreurs",
             "Les erreurs commises pendant la construction, devenues leçons."),
    Chapitre(16, "16-experiences", "Expériences interactives",
             "Toutes les expériences manipulables du laboratoire, au même endroit."),
    Chapitre(18, "18-glossaire", "Glossaire des concepts",
             "Les définitions courtes, reliées entre elles et aux pages qui les approfondissent."),
)

PAR_NUMERO = {c.numero: c for c in CHAPITRES}

NIVEAUX = {
    "directeur": ("Directeur", "À quoi cela sert, pourquoi c’est important, quand l’utiliser."),
    "apprenant": ("Apprenant", "Comment cela fonctionne, l’intuition, un exemple, une expérience."),
    "expert": ("Expert", "Mécanismes, hypothèses, limites, alternatives, erreurs à éviter."),
}

STATUTS = {
    "fait": ("Fait établi", "Vérifié, appuyé sur une source fiable."),
    "theorie": ("Théorie", "Cadre explicatif reconnu, qui peut être discuté ou dépassé."),
    "hypothese": ("Hypothèse", "Supposé, plausible, à tester."),
    "interpretation": ("Interprétation", "Lecture de l’auteur : un point de vue, pas un résultat."),
}

# Autres blocs `:::` reconnus (en plus des niveaux et des statuts).
AUTRES_BLOCS = {
    "experience": "Expérience interactive",
    "attention": "Attention",
    "exercice": "Exercice",
    "correction": "Correction",
    "marge": "Note en marge",
    "formule": "Formule",
    "figure": "Figure",
}

BLOCS_CONNUS = set(NIVEAUX) | set(STATUTS) | set(AUTRES_BLOCS)
