---
titre: "ADR 001 — Socle technique : Python pour le calcul, interface sans build"
resume: "Pourquoi FastAPI + NumPy + SQLite et une interface Preact/D3 en modules natifs."
duree: 5
ordre: 1
auteur: "directeur"
---


**Statut :** accepté (2027-01-01). **Décideur :** directeur.

## Contexte
Produit personnel, local, destiné à durer plusieurs années ; calculs numériques
(Monte-Carlo, sensibilité, graphes) qui doivent être testés contre des références
indépendantes ; aucune dépendance à un service distant. La machine ne dispose pas
de Node.js pour le compte d'administration.

## Décision
- **Tout calcul de référence en Python** (NumPy, SciPy, NetworkX), derrière une API
  FastAPI locale. Une seule source de vérité, testée par pytest.
- **Persistance SQLite** de documents JSON versionnés (historique conservé à chaque
  écriture) : schéma simple, sauvegarde par copie, export lisible.
- **Interface sans étape de construction** : modules ES natifs, Preact + htm, D3,
  vendorisés dans `web/vendor/`. Aucun `node_modules`, aucune chaîne npm à maintenir.

## Alternatives écartées
- *React + TypeScript + Vite* : meilleur outillage et typage, mais une chaîne de
  construction qui vieillit vite et l'installation d'un environnement Node. Le
  gain ne compense pas le coût de maintenance pour un projet personnel long.
- *Calculs dans le navigateur* : plus fluide pour les curseurs, mais deux
  implémentations à tenir cohérentes ou des calculs non testés. Réservé aux
  petites animations pédagogiques sans enjeu de justesse.
- *DuckDB/Polars* : pas de besoin analytique massif aujourd'hui.

## Conséquences
- Pas de typage statique côté interface : compensé par des contrats écrits
  (`docs/contrats/CONTRATS.md`) et des tests de bout en bout.
- Chaque interaction qui relance un calcul fait un aller-retour local (quelques
  millisecondes) ; les calculs lourds ont un volume plafonné.
