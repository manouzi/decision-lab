---
titre: "Passer un module au design system : la recette"
resume: "Table de correspondance, exemple avant/après et pièges, pour aligner un module existant sur Carnet-atlas en une séance."
duree: 5
ordre: 31
auteur: "direction artistique"
---

::: directeur
Un module qui n'utilise pas le design system se voit tout de suite : autre police, autres
boutons, dates brutes, et un thème sombre qui casse. Cette recette permet de migrer un module
en une séance, sans toucher à sa logique : on remplace des éléments de présentation par des
composants de `@ui/composants.js` et des classes de `composants.css`.
:::

::: expert
## 1. Trois gestes d'abord (dix minutes)

1. **Supprimer les redéfinitions de jetons** dans la feuille du module : pas de `--serie-*`,
   pas de variables de repli (`var(--encre, #1d1c1a)` devient `var(--encre)`). Les jetons existent,
   et la palette des séries a été validée pour le daltonisme dans les deux thèmes : la redéfinir
   annule cette vérification.
2. **Police** : l'interface (boutons, champs, tableaux, onglets) est en `var(--police-ui)`.
   Le serif (`--police-texte`, `--police-titre`) est réservé aux titres et à la prose.
   Retirer `font-family: var(--police-texte)` du conteneur racine du module.
3. **Six séries, pas huit** : `couleurSerie(k)` de `@ui/graphiques.js` renvoie `var(--serie-1…6)`.
   Au-delà de six options, regrouper ou passer en petits multiples.

## 2. Table de correspondance

| Élément actuel | Remplacer par |
|---|---|
| `<div class="module">` + `<h1>` + `<p class="sous-titre">` | `<${Page} largeur="large">` + `<${EnTete} surtitre="Atelier · Nom" titre="…" chapeau="…" actions=${…} />` |
| `<button class="s-bouton principal">` | `<${Bouton} surClic=${…}>` (principal par défaut) |
| `<button class="s-bouton">` | `<${Bouton} variante="secondaire">` ; dans un tableau : `petit` |
| bouton « retirer », « × », « + ajouter » | `<${Bouton} variante="discret" petit>` |
| `<div class="s-panneau"><h2>Titre</h2>…` | `<${Panneau} titre="Titre" meta="…">…</${Panneau}>` |
| grille de panneaux `.s-grille` | `<div class="dl-grille">` (colonnes ≥ 320 px, hauteurs indépendantes) |
| onglets maison `[[id, lib]]` | `<${Onglets} onglets=${L.map(([id, libelle]) => ({ id, libelle }))} actif=${a} surChangement=${choisir} />` |
| `<label class="s-champ"><span>Lib</span><input>` | `<${ChampTexte} libelle="Lib" valeur=${v} surChangement=${f} aide="…" />` (`multiligne` pour un textarea) |
| `<select>` dans un formulaire | `<${Selecteur} libelle="…" valeur=${v} options=${[{ valeur, libelle }]} surChangement=${f} />` |
| input ou select dans une cellule de tableau | garder l'élément natif, ajouter `class="dl-saisie"` |
| `<details class="s-hyp">` (hypothèses, limites, graine) | `<${BlocHypotheses} reponse=${r} />` : enveloppe CONTRATS §2 complète, maillon faible inclus |
| `<div class="s-avert">` | `<${Note} type="attention">…</${Note}>` |
| texte d'aide `.s-petit` | `class="meta"` |
| pastille `.s-pastille`, « mois 12 » | `class="meta"` en ligne, ou `<span class="chiffre">` pour un nombre |
| statut épistémique coloré maison | `<${BadgeStatut} statut="hypothese" confiance="moyenne" compact />` |
| nombre avec intervalle | `<${Chiffre} libelle="…" valeur=${m} bas=${p10} haut=${p90} unite="h" />` |
| tableau `.s-table` | `<table>` nu (base.css le met en forme) ; `class="n"` devient `class="chiffre"` sur les cellules numériques |
| graphe D3 maison | `histogramme`, `courbes`, `bandes`, `tornade`, `nuage`, `repartition` de `@ui/graphiques.js` (signature `(el, donnees, options) → { maj, detruire }`) |
| prédiction avant résultat | `<${Prediction} question="…" min max unite surPrediction valeurReelle />` |

## 3. Dates et nombres en français

```js
const date = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
// « 1 janv. 2027 » ; jamais l'ISO brut « 2027-01-01T00:30:54+00:00 » (sauf colonne triée d'un tableau, en .chiffre)
import { formatNombre } from "@ui/graphiques.js"; // précision adaptative, espace fine des milliers
```

## 4. Exemple avant / après (liste du Studio)

Avant :

```js
html`<div class="studio">
  <h1>Decision Studio</h1>
  <p class="s-sous-titre">Structurer une décision…</p>
  <div class="s-barre"><button class="s-bouton principal" onClick=${nouvelle}>Nouvelle décision</button></div>
  <div class="s-grille">
    <div class="s-panneau"><h2 style="margin-top:0">Décisions enregistrées</h2>
      <ul>${docs.map((x) => html`<li><a href=${"#/studio/" + x.id}>${x.contenu.titre}</a>
        <span class="s-petit"> · révision ${x.revision} · ${x.modifie}</span></li>`)}</ul></div>
  </div></div>`
```

Après :

```js
import { html, Page, EnTete, Panneau, Bouton } from "@ui/composants.js";
html`<${Page} largeur="large">
  <${EnTete} surtitre="Atelier · Decision Studio" titre="Structurer une décision"
    chapeau="Regarder une décision avec plusieurs méthodes, et voir ce qui devrait changer pour que vous choisissiez autrement."
    actions=${html`<${Bouton} surClic=${nouvelle}>Nouvelle décision</${Bouton}>`} />
  <div class="studio-colonnes">
    <${Panneau} titre="Décisions enregistrées" meta=${docs.length + " au total"}>
      <ul class="studio-liste">${docs.map((x) => html`<li>
        <a href=${"#/studio/" + x.id}>${x.contenu.titre}</a>
        <span class="meta">${date(x.modifie)} · révision ${x.revision}</span></li>`)}</ul>
    </${Panneau}>
  </div>
</${Page}>`
// CSS du module : .studio-liste { list-style: none; padding: 0; } .studio-liste li { padding: var(--e-3) 0; border-bottom: 1px solid var(--trait); display: grid; gap: 2px; }
// .studio-liste a { font-family: var(--police-titre); font-size: var(--taille-3); color: var(--encre); text-decoration: none; }
```

## 5. Contrôle avant de signaler

- `grep -n "#[0-9a-fA-F]\{3,6\}\|font-family: [A-Z\"']" web/modules/<module>/*.css` ne renvoie rien.
- Capture à 1440 et à 1024, en clair **et** en sombre (`localStorage.setItem("dl-theme", "sombre")`) :
  aucun texte illisible, aucun fond blanc résiduel.
- Les classes propres au module sont préfixées par son identifiant (`studio-`, `strategie-`) ;
  `dl-*` est réservé au design system.
:::
