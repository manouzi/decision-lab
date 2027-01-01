---
titre: "ADR 202 — Future Simulator : copule gaussienne, analyseur d'expressions restreint, robustesse par loi de rechange"
resume: "Corrélations en rangs, formules sans exécution de code arbitraire, et une mesure de ce que devient la probabilité si une hypothèse est fausse."
duree: 5
ordre: 202
auteur: "modélisation"
---

**Statut :** accepté (2027-01-01). **Décideur :** modélisation.

## Décision
- **Corrélations** : exprimées en rangs (Spearman), plus intuitives et invariantes par changement
  d'échelle ; appliquées par une copule gaussienne ($\rho = 2\sin(\pi\rho_s/6)$). Une matrice non
  définie positive est corrigée par troncature des valeurs propres, avec un avertissement.
- **Expressions** : analyse par l'arbre syntaxique de Python avec une liste blanche de nœuds et de
  fonctions ; aucun accès aux attributs, aux appels libres ni aux importations ; tailles et
  exposants bornés. Aucune évaluation de code arbitraire.
- **Robustesse** : pour chaque entrée, nouvelle simulation avec la même graine et la loi de
  rechange déclarée ; à défaut, un décalage d'un écart-type dans le sens défavorable, déterminé
  par une simulation pilote. L'hypothèse qui fait le plus baisser la probabilité de succès est le
  maillon faible.
- **Sobol** : estimateurs de Saltelli et de Jansen ; calcul à la demande seulement, car il coûte
  $N(k+2)$ évaluations. Avertissement si des corrélations sont déclarées.

## Conséquences
L'analyse de robustesse change une hypothèse à la fois et ne voit pas les combinaisons. Le
décalage par défaut d'un écart-type est une convention, affichée comme telle.
