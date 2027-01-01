---
titre: "ADR 203 — Format commun des expériences du Simulation Playground"
resume: "Une fiche déclarative et une fonction simuler(p, graine) ; l'interface générique fait le reste."
duree: 5
ordre: 203
auteur: "modélisation"
---

**Statut :** accepté (2027-01-01). **Décideur :** modélisation.

## Décision
- Une expérience est un module de `decision_lab.simulation.experiences` qui expose `FICHE`
  (problème, prédiction numérique ou à choix, paramètres bornés, situations à comparer, mécanismes,
  limites, application, références) et `simuler(p, graine)`. Ce dernier renvoie `reponse`,
  `chiffres` et `graphiques` dans les formats de `@ui/graphiques.js`.
- Le registre valide et borne les paramètres (422 sinon), exécute les situations avec la même
  graine et produit l'enveloppe commune (CONTRATS §2).
- L'interface masque le résultat tant que la prédiction n'est pas notée. La réponse à la question
  de prédiction est toujours calculée avec les réglages par défaut, pour que la comparaison reste
  juste après modification des curseurs.
- `comparaison_graphique` désigne le graphique à superposer pour les situations (aucun si ce
  graphique ne dépend pas du paramètre qui varie) ; `rendu_sur_mesure` permet un rendu propre.
- Quand une formule exacte existe, la réponse vient de la formule, et la simulation est montrée à
  côté (files d'attente : la simulation converge lentement près de la saturation).

## Conséquences
Les expériences 4, 8 et 9, construites par « décision » dans le Studio avec leur propre interface,
sont simplement listées avec un lien. Ajouter une expérience ne demande aucun code d'interface.
