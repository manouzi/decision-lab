---
titre: "ADR 200 — Modèle d'allocation du temps : mécanismes explicites, aucune stratégie favorisée"
resume: "Cinq stratégies simulées semaine par semaine sur des futurs communs ; cas limites et balayage pour montrer où chacune gagne."
duree: 5
ordre: 200
auteur: "modélisation"
---

**Statut :** accepté (2027-01-01). **Décideur :** modélisation.

## Contexte
La Livraison 1 compare des façons de répartir 52 semaines entre apprentissages et projets. Un
modèle de ce type favorise facilement une stratégie par le seul choix de ses paramètres.

## Décision
- Simulation hebdomadaire vectorisée (NumPy) : apprentissage en S ou à rendements décroissants,
  oubli exponentiel vers un plancher, efforts lognormaux, énergie (fatigue, stress, lassitude,
  repos), imprévus, coûts de fragmentation, de remise en route et de replanification.
- La stratégie « marges » reprend l'ordre de la concentration, pour isoler l'effet de la réserve.
- Pour chaque stratégie, un cas limite où elle gagne strictement, vérifié par les tests.
- Balayage de deux paramètres (au plus 9 × 9 cases) ; une case est « indiscernable » si l'écart
  est inférieur à deux erreurs types.
- Les hypothèses de valeur (projets, livraisons partielles) sont marquées « intuition » dans la
  situation et exposées comme maillon faible.

## Conséquences
Avec les hypothèses par défaut, concentration et réaffectation dynamique mènent. Ce résultat est
présenté comme dépendant de la valeur des livraisons partielles et du coût des changements. Le
modèle n'est pas calibré : il montre des mécanismes, pas des prévisions.
