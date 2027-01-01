---
titre: "ADR 500 — Une bibliothèque statique, générée, lisible hors ligne"
resume: "Pourquoi la documentation est produite par un petit générateur maison à partir de Markdown, sans moteur de site ni étape de construction JavaScript."
duree: 5
ordre: 500
auteur: "pédagogie"
---

::: directeur
La bibliothèque est un produit à part entière du laboratoire. Elle doit s'ouvrir sans
serveur (double-clic sur `docs/site/index.html`), durer des années sans maintenance et
refuser les erreurs silencieuses : une référence inconnue ou un lien cassé fait échouer la
vérification (`./dl check`).
:::

## Contexte

Le mandat (§14) demande une bibliothèque HTML locale, magnifique, à trois niveaux de lecture,
avec des sources vérifiables et la distinction des statuts épistémiques. Cinq rôles y écrivent
en parallèle. Aucune dépendance réseau n'est admise à l'exécution.

## Décision

Un générateur compact (`src/decision_lab/bibliotheque/`) fondé sur **markdown-it-py** et
**mdit-py-plugins**, déjà dépendances du projet :

- blocs `:::` (extension *container*) pour les niveaux, les statuts et les blocs pédagogiques ;
- règles en ligne propres pour les citations `[@cle]` et les renvois au glossaire `[[terme]]` ;
- pages statiques à **liens relatifs** uniquement, scripts classiques (les modules ES sont
  bloqués en `file://`), index de recherche livré comme fichier JavaScript plutôt que JSON
  chargé par `fetch` (refusé en `file://`) ;
- niveau de lecture appliqué par un attribut sur `<html>` posé avant le premier rendu et
  mémorisé dans `localStorage` : pas de clignotement, pas de serveur ;
- formules : petit convertisseur d'un sous-ensemble de LaTeX vers Unicode et HTML, faute de
  moteur TeX vendorisé.

## Alternatives écartées

::: interpretation
- **MkDocs, Sphinx, Hugo** : excellents, mais une dépendance de plus, un thème à contraindre
  pour les trois niveaux et les statuts, et des sorties qui supposent souvent un serveur.
- **Rendu dans l'application (Preact)** : la documentation dépendrait de l'application ;
  elle deviendrait illisible si celle-ci ne démarre pas.
- **KaTeX ou MathJax vendorisés** : rendu supérieur, mais plusieurs centaines de kilo-octets
  et des polices ; à reconsidérer si les chapitres experts en ont réellement besoin.
:::

## Conséquences

- Les auteurs écrivent du Markdown presque ordinaire (guide : `docs/bibliotheque/GUIDE-AUTEURS.md`).
- `--verifier` échoue sur : lien interne ou ancre introuvable, lien absolu, référence ou terme
  inconnu, bloc inconnu ou `:::` resté dans le texte, YAML illisible, référence sans moyen de
  vérification.
- Les blocs `exercice`, `correction`, `marge`, `formule` et `figure` complètent la liste du
  contrat §8 ; ils sont facultatifs.
- La construction vide `docs/site/` ; elle refuse de vider un dossier qui ne porte pas sa
  marque, pour ne jamais détruire un répertoire passé par erreur en `--sortie`.
