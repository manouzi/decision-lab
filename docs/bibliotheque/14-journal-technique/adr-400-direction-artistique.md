---
titre: "ADR 400 — Direction artistique « Carnet-atlas »"
resume: "Pourquoi Decision Lab ressemble à un carnet de réflexion doublé d'un atlas, et non à un tableau de bord."
duree: 5
ordre: 400
auteur: "direction artistique"
---


**Statut** : accepté (2027-01-01). **Propriétaire** : direction artistique.

## Contexte

Le mandat (§13) demande une application calme, élégante, intellectuellement stimulante,
extrêmement claire, où l'on a envie de passer une heure à réfléchir. Il cite cinq
inspirations : atlas interactif, laboratoire scientifique contemporain, carnet haut de
gamme, bibliothèque personnelle, expérience éditoriale immersive. Il interdit les interfaces
génériques, les cartes répétitives, les dégradés systématiques et les animations inutiles.

## Options explorées

Trois planches statiques, rendues dans un vrai navigateur et capturées
(`web/design/planches/`, captures datées dans `13-architecture/captures/`) :

| Planche | Idée | Forces | Faiblesses constatées à la capture |
|---|---|---|---|
| A — Atlas interactif | cadre cartographique, cartouche, échelle, Fraunces | forte personnalité, idéal pour les cartes de système | étiquettes qui débordent des nœuds, grand vide sous la carte, capitales espacées fatigantes en navigation |
| B — Laboratoire contemporain | tableau de bord net, Plex Sans, cobalt | très lisible, dense, commandes claires | générique (ressemble à tout outil SaaS), cartes identiques répétées, bleu saturé qui se lit comme « option gagnante » |
| C — Carnet éditorial | colonne de lecture, notes en marge, Newsreader | meilleur confort de lecture, identité calme et singulière | trop peu dense pour les ateliers ; les commandes n'y ont pas de place naturelle |

## Décision

Une **synthèse « Carnet-atlas »** :

- **Le carnet (C) pour le fond et la prose** : papier chaud (`--fond` #f4f0e6), encre
  presque noire, serif **Newsreader** pour les titres et tout texte de réflexion
  (descriptions, hypothèses, journal), mesure de lecture de 66 caractères, notes en marge.
- **L'atlas (A) pour les cartes et les graphiques** : filets de structure, légendes de type
  cartouche, annotations en mono, polarités et délais notés comme sur une carte.
- **Le laboratoire (B) pour les commandes et les chiffres** : **IBM Plex Sans** pour
  l'interface, **IBM Plex Mono** à chiffres tabulaires pour les nombres, curseurs fins,
  états de focus nets.

Règle résumée : *serif pour penser, sans pour agir, mono pour compter.*

Couleurs : deux accents seulement. L'**encre bleue** (`--accent`) signale ce qui se
manipule ; la **brique** (`--accent-2`) annote (surtitres, polarité, repères). Aucune couleur
« gagnante » : `--positif`/`--negatif` décrivent un sens d'effet, jamais un jugement sur une
option (CONTRATS §0.4).

**Statuts épistémiques** : chaque statut combine une teinte, un glyphe et un trait
(fait ■ plein, observation ●, hypothèse ◇ tireté, intuition ○ pointillé ; relation
démontrée en trait plein épais, incertaine en tireté fin). Ils restent lisibles en niveaux
de gris et pour les daltoniens.

**Thème sombre** proposé (choix de l'utilisateur, mémorisé localement), conçu avec ses
propres teintes et non par inversion automatique. Le clair reste le thème par défaut.

## Vérifications

- Contrastes WCAG calculés : tous les textes ≥ 4,5:1 sur `--fond` et `--surface`, dans les
  deux thèmes (encre 14,3:1 ; `--encre-3`, le plus faible, 4,7:1).
- Palette des séries de graphiques passée au validateur de la compétence dataviz
  (bande de luminance, chroma, séparation en vision daltonienne, contraste) : aucune erreur ;
  une alerte tolérée (paire ocre/vert ΔE 7,6 en protanopie), compensée par un second
  codage (motif de trait, étiquettes directes).
- Polices : fichiers locaux sous licence SIL OFL 1.1 (`web/design/polices/LICENSE-*.txt`),
  aucun chargement réseau.

## Conséquences

- Les modules utilisent `@ui/composants.js` et les jetons : leur apparence suit le design
  system sans effort. Les écrans doivent alterner feuilles, filets et prose plutôt que
  d'empiler des panneaux identiques.
- Fraunces n'est gardée que pour la planche A (mémoire de l'exploration) ; elle n'est pas
  chargée par l'application.
- Coût : deux familles de polices principales (≈ 500 Kio en tout, mises en cache).
