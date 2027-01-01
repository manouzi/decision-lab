---
titre: "ADR 100 — Science de la décision : méthodes, garde-fous et choix de calcul"
resume: "Pourquoi le Decision Studio juxtapose plusieurs méthodes, comment il protège les critères qualitatifs, et quelles erreurs ont été corrigées en route."
duree: 5
ordre: 100
auteur: "décision"
---

## Contexte

Le mandat demande d'outiller la décision sans tout transformer en score, d'afficher les
hypothèses, de montrer quand le classement change et de répondre à la question « qu'est-ce qui
devrait être différent pour que je choisisse une autre option ? ».

## Décisions

1. **Plusieurs méthodes côte à côte, aucune « officielle ».** Somme pondérée, tirages de poids,
   Pareto, surclassement simplifié, lexicographique, seuils de satisfaction. Le désaccord entre
   méthodes est présenté comme une information.
2. **Contrainte ≠ poids.** Les contraintes éliminent avant tout calcul ; l'option éliminée reste
   affichée avec son score et la raison de son élimination.
3. **Qualitatif protégé.** Un critère qualitatif n'entre dans aucun calcul. Un critère ordinal
   n'entre dans la somme pondérée qu'avec `conversion_numerique: true`, décidé par l'utilisateur.
4. **Neutralité de l'interface.** Options toujours dans l'ordre de saisie ; séries de couleurs
   d'égale intensité ; aucune mise en avant de l'option en tête ; prédiction demandée avant
   l'affichage des résultats.
5. **Recalcul complet pour « et si ? ».** La valeur d'évaluation nécessaire pour passer en tête
   est cherchée par dichotomie avec recalcul, dans le `domaine` déclaré du critère.
6. **Données auxiliaires dans le document de décision** (`incertitude`, `arbre`, `cout_benefice`,
   `ahp`) : une décision reste un seul document versionné (consigné dans CONTRATS §5).
7. **Strategy Lab sur NetworkX** : graphe orienté acyclique des étapes, chemin critique, et
   réutilisation du module d'incertitude pour la robustesse et la valeur d'option.

## Erreurs corrigées (musée des erreurs)

- *Bornes de normalisation supposées fixes.* La première version calculait la valeur nécessaire
  en gardant les bornes ; un test par recalcul a montré que si l'option modifiée était la pire
  sur ce critère, la borne bougeait et la valeur proposée ne suffisait pas. Corrigé par dichotomie
  avec recalcul.
- *Valeurs impossibles proposées.* La vue « et si ? » proposait une probabilité de 2,7 et une
  énergie de 131 sur 100. Ajout du `domaine` par critère ; au-delà, « aucune valeur possible ne
  suffit ».
- *Charge tronquée.* Les heures des étapes finissant après l'échéance disparaissaient du graphe
  de charge. Le tableau s'étend désormais jusqu'à la fin au plus tôt.
- *Texte interprété comme balise.* Avec htm, le caractère « < » écrit en texte dans un gabarit
  est lu comme une balise : l'écrire comme expression (`${"<"}`).

## Conséquences et limites

Les calculs supposent la neutralité face au risque et des évaluations indépendantes ; le
surclassement est une version simplifiée d'ELECTRE (ni seuils d'indifférence ni de préférence
par critère). Les tirages de poids dépendent de la loi choisie, affichée avec la graine.
