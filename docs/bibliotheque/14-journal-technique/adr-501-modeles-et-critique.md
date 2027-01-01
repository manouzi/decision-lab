---
titre: "ADR 501 : fiches de modèles en YAML, source unique de l'atelier et de la bibliothèque"
resume: "Les modèles mentaux et les méthodes critiques sont des données validées, rendues par l'application et par le générateur de la bibliothèque."
duree: 5
ordre: 501
auteur: "pédagogie"
---

**Contexte.** Le mandat demande 30 modèles mentaux à 11 rubriques, manipulables dans
l'application, et des chapitres de bibliothèque sur les mêmes sujets. Écrire deux fois le
même contenu garantit qu'il divergera.

**Décision.**

- Chaque modèle est un fichier `contenus/modeles/<id>.yaml` (rubriques en Markdown, sources
  par clé de `references.yaml`) et, pour l'expérience, un module
  `web/modules/modeles/experiences/<id>.js` qui exporte `monter(racine, ctx)`.
- Un validateur (`python -m decision_lab.modeles`) refuse une rubrique manquante, une source
  ou un concept associé inconnus, une expérience absente. Les tests l'exécutent.
- Le générateur de la bibliothèque produit le chapitre 06 à partir des mêmes fichiers
  (trois niveaux : introduction et exemple professionnel ; explication, expérience, exercice ;
  limites, concepts associés et sources).
- L'esprit critique suit le même principe : `contenus/critique/methodes.yaml` et `biais.yaml`,
  règles de détection écrites en Python (`critique/regles.py`), sans IA : chaque règle est
  lisible, testée, et l'interface dit ce que l'outil ne peut pas faire.

**Alternatives écartées.** Des pages Markdown uniques lues par l'application (perd la
structure en rubriques) ; un modèle de langue pour « évaluer » une affirmation (invérifiable,
hors ligne impossible, et simulerait une compréhension que l'outil n'a pas).

**Conséquences.** Ajouter un modèle = un YAML, un JS, une vérification. Les règles critiques
produisent des faux positifs et des faux négatifs : elles sont présentées comme des
**questions**, jamais comme un verdict.
