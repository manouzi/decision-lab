---
titre: "ADR 303 — Assistance par IA : interface seulement, désactivée par défaut"
resume: "Fonctionnement complet sans IA ; aucune donnée transmise sans action et consentement explicites."
duree: 5
ordre: 303
auteur: "architecture"
---

**Statut :** accepté (2027-01-01). **Décideur :** architecture.

## Contexte
Le mandat exige un produit utilisable sans API payante, sans modèle local, sans transfert
automatique vers une IA. Une assistance future (reformuler, critiquer des hypothèses) peut
être utile, à condition de ne jamais devenir une dépendance ni une fuite.

## Décision
- `decision_lab.ia` ne contient qu'un **protocole** (`Assistant` : `disponible`, `apercu`,
  `proposer`) et une seule implémentation, `AssistantDesactive`, qui ne transmet rien.
  **Aucun appel réseau n'existe dans le code.**
- Routes : `GET /api/systeme/ia` (état et garde-fous), `POST /api/systeme/ia/proposer` → 503
  « désactivée : aucune donnée n'a été transmise ».
- Garde-fous pour toute implémentation future, non négociables :
  1. désactivée par défaut (`DECISION_LAB_IA=1` requis) et jamais nécessaire à une fonction ;
  2. aucune donnée envoyée sans **action explicite** de l'utilisateur, pour une demande précise ;
  3. **aperçu exact** de ce qui partirait (`apercu`) et consentement donné pour cette demande-là,
     jamais mémorisé globalement ;
  4. l'utilisateur choisit les extraits joints ; rien d'autre n'est lu ;
  5. toute proposition porte le statut `intuition` et la mention « à vérifier, jamais une source » ;
  6. une implémentation réelle exige un nouvel ADR, une relecture et des tests prouvant 1 à 5.
