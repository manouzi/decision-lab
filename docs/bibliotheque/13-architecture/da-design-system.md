---
titre: "Le design system « Carnet-atlas »"
resume: "Jetons, composants et graphiques partagés : comment donner à chaque écran la même clarté calme."
duree: 15
ordre: 40
auteur: "direction artistique"
---


::: directeur
**En une minute.** Toute l'interface partage une même grammaire visuelle : papier chaud,
encre sombre, serif pour la réflexion, sans pour les commandes, mono pour les chiffres.
L'incertitude a toujours une *forme* (glyphe, trait plein ou pointillé), pas seulement une
couleur. Aucune couleur ne désigne une « bonne » option. La vitrine vivante est à
l'adresse `#/design` de l'application ; le choix de la direction est justifié dans
l'ADR 400.
:::

::: apprenant
## Pourquoi un design system ?

Un design system est un vocabulaire commun : des **jetons** (couleurs, tailles, espaces,
durées nommés), des **composants** (boutons, champs, badges) et des **règles d'usage**.
Il évite que chaque écran réinvente ses couleurs et rend l'application prévisible : un
pointillé veut dire « incertain » partout, un surtitre brique annonce toujours une section.

## Les trois voix typographiques

| Voix | Police | Usage |
|---|---|---|
| Penser | Newsreader (serif) | titres, descriptions, hypothèses, journal (classe `.prose`) |
| Agir | IBM Plex Sans | libellés, boutons, menus, champs |
| Compter | IBM Plex Mono | nombres, graines, quantiles (classe `.chiffre`) |

## Lire un statut

| Statut | Glyphe | Trait (liens, bordures) |
|---|---|---|
| Fait établi | ■ carré plein | plein |
| Observation | ● rond plein | plein, fin |
| Hypothèse | ◇ losange | tireté |
| Intuition | ○ rond pointillé | pointillé |
| Relation démontrée | — | plein épais |
| Relation incertaine | — | tireté fin |
:::

::: attention
Un lien dessiné sur une carte n'est jamais une preuve de causalité. Le trait exprime le
degré d'étaiement déclaré par l'utilisateur, pas une vérité.
:::

::: expert
## Mode d'emploi pour les modules

Fichiers (propriété : direction artistique) :

- `web/design/jetons.css` — variables CSS ; noms réservés par CONTRATS §7, plus
  `--police-ui`, `--taille-0…6`, `--mesure`, `--serie-1…6`, `--sequentiel`, `--trait-*`
  (motifs de tirets par statut), `--accent-doux`, `--trait-fort`, `--courbe`.
- `web/design/base.css` — typographie, `.prose`, `.chapeau`, `.surtitre`, `.meta`,
  `.chiffre`, tableaux, focus.
- `web/design/composants.css` — styles `dl-*` des composants et de la coquille.
- `web/ui/composants.js` — `html`, `Page`, `EnTete`, `Panneau`, `Curseur`, `ChampTexte`,
  `Selecteur`, `Onglets`, `BadgeStatut`, `GlypheStatut`, `LegendeStatuts`,
  `BlocHypotheses`, `Prediction`, `Bouton`, `Note`, `RappelCausalite`, `Chiffre`,
  `STATUTS`, `couleurStatut`, `appliquerTheme`.
- `web/ui/graphiques.js` — `histogramme`, `courbes`, `bandes`, `tornade`, `nuage`,
  `repartition`, toutes `(el, donnees, options) → {maj, detruire}` ; `couleurSerie(i)`,
  `formatNombre(v)`.

```js
import { html, Page, EnTete, Panneau, Curseur, BlocHypotheses } from "@ui/composants.js";
import { histogramme } from "@ui/graphiques.js";
```

Conventions :

- `BlocHypotheses` accepte directement l'enveloppe de réponse de CONTRATS §2
  (`reponse=${r}`) et affiche maillon faible, graine et tirages.
- Les graphiques lisent les couleurs par variables CSS : le thème sombre s'applique sans
  recalcul. Chacun offre une bulle au survol et un tableau des données (accessibilité).
- Précision adaptative des nombres (`formatNombre`) : 212 et non 212,41 — pas de fausse
  précision.
- Les séries gardent leur couleur selon leur **position de saisie**, jamais selon leur rang.
- `Prediction` masque son contenu (`children`) tant que l'utilisateur ne s'est pas engagé.
- Styles propres à un module : classes préfixées par l'identifiant du module ; le préfixe
  `dl-` est réservé.

## Accessibilité vérifiée

Contrastes WCAG ≥ 4,5:1 pour tous les textes, dans les deux thèmes. Palette des séries
contrôlée par simulation de daltonisme (voir ADR 400). `prefers-reduced-motion` ramène
les durées à zéro. Focus visible en encre bleue sur tous les éléments interactifs.
:::

::: expert
## Coquille, accueil et System Mapper

- **Coquille** (`web/app.js`) : barre de navigation construite à partir des manifestes
  (`famille` : atelier, experience, bibliotheque ; `coquille` pour les modules hors menu),
  bascule de thème mémorisée localement, transition d'entrée de 240 ms, annulation des
  navigations concurrentes.
- **Accueil** (`#/accueil`) : poser une question (crée un dossier), reprendre un dossier,
  prochaine réévaluation (champ `prochaine_reevaluation` de `GET /api/dossiers`), une
  expérience de cinq minutes (rotation quotidienne déterministe), table des matières.
- **System Mapper** (`#/carte`) : voir l'ADR 401. Composant réutilisable :
  `monterCarte(el, carte, {lectureSeule, surSelection, surChangement})` dans
  `@modules/carte/vue-carte.js`, qui renvoie `{maj, analyse, selectionner, ajuster, focaliser, detruire…}`.
:::
