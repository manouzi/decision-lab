---
titre: "ADR 201 — Nombres aléatoires communs et écarts appariés"
resume: "Toutes les stratégies affrontent les mêmes futurs ; on compare des différences appariées avec leur erreur type."
duree: 5
ordre: 201
auteur: "modélisation"
---

**Statut :** accepté (2027-01-01). **Décideur :** modélisation.

## Contexte
Comparer cinq stratégies sur des tirages indépendants ajoute le bruit de cinq échantillons aux
écarts mesurés : il faudrait beaucoup plus de tirages pour les distinguer.

## Décision
- Les aléas (imprévus, efforts réels, vitesse d'apprentissage, énergie) sont tirés une fois par
  graine, puis partagés par toutes les stratégies.
- Les écarts sont calculés futur par futur, avec leur erreur type de Monte-Carlo. Un écart
  inférieur à deux erreurs types est déclaré « indiscernable » dans l'interface.
- Le regret d'une stratégie est son écart, dans chaque futur, à la meilleure stratégie de ce futur.
- La même règle vaut pour la robustesse du Future Simulator : même graine, une seule loi changée.

## Conséquences
Les différences sont bien plus précises à tirages égaux. En contrepartie, le regret dépend de
l'ensemble des stratégies comparées : en ajouter une peut changer celui des autres.
