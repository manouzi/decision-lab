---
titre: "ADR 302 — Journal des décisions : prévisions explicites, calibration, diagnostic à règles"
resume: "Prévisions binaires datées, Brier et Murphy exacts, Wilson, seuil d'affichage, règles visibles."
duree: 5
ordre: 302
auteur: "architecture"
---

**Statut :** accepté (2027-01-01). **Décideur :** architecture.

## Décision
- Résultats anticipés saisis aussi comme **prévisions binaires** « P(événement) = p d'ici
  une date », résolues plus tard (survenu, non survenu, indéterminé). Sans elles, aucune
  calibration n'est possible.
- Score de Brier ; décomposition de Murphy par **valeur annoncée identique** (identité
  BS = REL − RES + UNC exacte, vérifiable) ; courbe en 10 intervalles avec intervalle de
  Wilson à 95 %. Courbe masquée sous 20 prévisions résolues (`CALIBRATION_MIN`), avertissement
  sous 100. Exemples fictifs inclus par défaut mais décomptés et désactivables.
- Diagnostic : questionnaire de 8 questions, 6 règles affichées mot pour mot, une alerte de
  biais rétrospectif. Les règles produisent des *pistes* ; l'utilisateur coche lui-même les
  catégories retenues et écrit sa leçon.
- Le résultat et le diagnostic modifient l'entrée, mais la version d'origine reste dans
  l'historique : on peut vérifier que la prévision précède l'issue.

## Alternatives écartées
Score logarithmique (pénalité infinie pour une certitude fausse : décourageant pour un
débutant) ; regroupement en 10 intervalles pour la décomposition (identité inexacte, terme
résiduel à expliquer) ; diagnostic automatique « verdict » (juge à la place de l'utilisateur).

## Sources
Score de Brier [@brier-1950] ; décomposition de Murphy [@murphy-1973] ; intervalle de
Wilson [@wilson-1927].
