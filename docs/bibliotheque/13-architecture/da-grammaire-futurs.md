---
titre: "Grammaire visuelle des futurs simulés"
resume: "Comment le Future Simulator montre une distribution sans fausse précision : fourchettes, fréquences, seuil, robustesse, et la question « et si c'était faux ? »."
duree: 5
ordre: 32
auteur: "direction artistique"
---

::: directeur
Le simulateur de futurs est l'écran où la fausse précision guette le plus : un seul nombre,
affiché en gros, se lit comme une promesse. Cette grammaire donne à l'incertitude **la même
dignité visuelle que la médiane**, et distingue deux doutes différents : l'erreur de simulation,
petite et calculable, et le doute sur le modèle, souvent bien plus grand. La vitrine vivante
est à l'onglet « Futurs » de `#/design`.
:::

::: apprenant
## Six règles

1. **Jamais une médiane seule.** Le composant `Fourchette` affiche P10, P50 et P90 au même
   corps, sur une règle où la médiane est placée à sa position réelle : une distribution
   asymétrique se voit au premier coup d'œil.
2. **Une probabilité s'écrit en fréquence** : « 63 futurs sur 100 », jamais « 63,4 % ».
   Les fréquences naturelles sont mieux comprises que les pourcentages
   [@gigerenzer-hoffrage-1995].
3. **Deux incertitudes, deux formes.** L'intervalle de tirage (Wilson) ne mesure que l'erreur
   due au nombre de tirages ; il est écrit en petit avec la mention « erreur de simulation
   seulement ». Le doute sur le modèle se montre par la robustesse : que devient la conclusion
   si chaque hypothèse fragile était fausse ?
4. **L'échec se lit sans couleur** : les futurs en échec sont hachurés et étiquetés « échec »,
   le seuil est un trait plein légendé.
5. **« Et si c'était faux ? » superpose, n'efface pas** : la variante apparaît en contour
   pointillé par-dessus la distribution de référence, et les chiffres rappellent la référence
   (« contre 178 à 326 h si l'hypothèse tient »).
6. **Prédire avant de voir** : dans une expérience, la fourchette n'apparaît qu'après la
   `Prediction` de l'utilisateur.
:::

::::: expert
## Composants et correspondance avec `simulation/futurs.py`

| Résultat de `POST /api/futurs/simuler` | Affichage |
|---|---|
| `resultat.sortie` (quantiles, `histogramme`) | `Fourchette` (p10, p50, p90) + `histogramme(el, {classes}, {quantiles: false, reperes})` |
| `resultat.reussite` (`p`, `bas`, `haut`, `libelle`) | « k futurs sur 100 » + `frequences(el, {p, bas, haut})` + option `seuil` de l'histogramme |
| `resultat.sensibilite` (`mediane_si_bas`, `mediane_si_haut`) | `tornade(el, {base, barres: [{nom, bas, haut}]})` |
| `resultat.robustesse` (`p_reference`, `hypotheses[].p_reussite`, `bascule`) | `ecarts(el, {reference, seuil: 0.5, lignes: [{nom, valeur, bascule}]})` |
| variable avec `alternative` (« et si cette hypothèse était fausse ? ») | bascule qui relance la simulation et passe `comparaison: {classes, libelle}` à l'histogramme |
| `resultat.temporel` | `bandes(el, {points: [{x, p05, p25, p50, p75, p95}]})` |
| `resultat.evenement_rare` | phrase en fréquence (« environ 1 futur sur 400 »), avec la règle de trois si zéro occurrence |
| `hypotheses`, `limites`, `maillon_faible`, `graine`, `tirages` | `BlocHypotheses reponse={…}` sous les résultats |

Options ajoutées à `@ui/graphiques.js` :

- `histogramme(…, { seuil: { x, reussite: "au-dessus" | "en-dessous", libelle }, comparaison: { valeurs | classes, libelle } })` ;
- `frequences(el, { p, bas, haut }, { libelleReussite, libelleEchec })` : grille de cent points,
  pleins (réussite même à la borne basse), pointillés (zone d'incertitude), vides ;
- `ecarts(el, { reference, seuil, lignes })` : haltères, le triangle ▲ et le mot « bascule »
  marquent une hypothèse qui fait franchir le seuil de conclusion.

::: attention
Arrondir à l'affichage selon l'ordre de grandeur (`formatNombre`) : 252 h, et non 252,37 h. Un
chiffre après la virgule suggère une précision que le modèle n'a pas.
:::
:::::
