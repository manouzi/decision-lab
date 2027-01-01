---
titre: "ADR 305 — Exercices de calibration séparés des décisions réelles"
resume: "Questions à réponse vérifiable, corrigées par le serveur, stockées sous un genre distinct."
duree: 5
ordre: 305
auteur: "architecture"
---

**Statut :** accepté (2027-01-01). **Décideur :** architecture, à la demande du directeur.

## Contexte
La calibration des décisions réelles demande au moins 20 prévisions résolues, donc des mois.
L'utilisateur a besoin d'un retour rapide sur sa manière de doser sa confiance. Le mandat
interdit d'inventer des faits ou des références.

## Décision
- **Contenu.** Seulement des faits stables et vérifiables : calculs (recalculés par les tests),
  définitions du SI de 2019, résolutions de l'UAI, dates figurant dans le titre officiel d'un
  texte. Chaque question porte sa source et une explication. Pas de question sur des données
  qui changent (populations, altitudes mesurées, records).
- **Formats.** « Vrai ou faux » avec une confiance de 50 % à 100 % dans la réponse choisie,
  et intervalles à 80 %.
- **Séparation.** Genre de document `exercice`, routes `/api/journal/exercices*`, page
  `#/journal/exercices`. La route `/api/journal/calibration` ne lit que le genre `journal`,
  et un test vérifie qu'aucune série ne s'y mêle.
- **Correction côté serveur.** Le client n'envoie que ses réponses (schéma strict,
  `extra="forbid"`) ; un champ « juste » envoyé par le client est refusé.
- **Effacement.** Possible seulement avec `confirmer=true` et une confirmation dans
  l'interface ; les séries restent archivées dans l'historique (mandat : aucune suppression
  sans accord).

## Conséquences
- Une mesure disponible en quelques minutes, à interpréter avec prudence : la calibration
  sur des questions de culture générale ne se transfère pas forcément aux décisions
  personnelles (c'est écrit dans les limites du bilan).
- Banque petite (46 questions) : au-delà, les questions reviennent, signalées comme déjà vues.
  Pédagogie peut enrichir la banque ; toute nouvelle question de calcul doit être ajoutée
  au test qui la recalcule, sinon le test échoue.

## Options écartées
- Questions de culture générale sans source vérifiable : contraire au mandat.
- Mêler ces scores à ceux du journal : fausserait la mesure de vos vraies décisions.
- Générer les questions par IA : l'assistance IA est désactivée par défaut (ADR 303), et
  sans vérification les réponses pourraient être fausses.
