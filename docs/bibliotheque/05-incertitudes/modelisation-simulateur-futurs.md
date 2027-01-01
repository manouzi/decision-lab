---
titre: "Simuler des futurs : distributions, corrélations, et l'hypothèse qui fait tout basculer"
resume: "Comment le Future Simulator tire des milliers de futurs, ce que ses chiffres veulent dire, et pourquoi une probabilité de succès vaut ce que vaut sa plus fragile hypothèse."
duree: 15
ordre: 20
auteur: "modélisation"
---

::: experience app:/futurs Ouvrir le Future Simulator
:::

::: directeur
**Ce que c'est.** On décrit chaque grandeur incertaine par une plage plausible (une
distribution), on relie les grandeurs par des calculs, puis l'outil tire 10 000 futurs et compte.
**Pourquoi ça compte.** « 71 % de chances de réussir » rassure. Mais si la demande avait été
surestimée, ce chiffre tombe à 22 % dans l'exemple de l'Atelier Ferrand (fictif).
**Ce qu'on en retient.** Regardez toujours le panneau « si cette hypothèse était fausse » avant
le chiffre principal : il dit sur quoi repose la décision.
:::

## Ce que fait l'outil

1. **Tirer.** Chaque variable suit une loi : normale, lognormale, triangulaire, PERT, uniforme,
   bêta, Bernoulli ou discrète. Les tirages se font par inversion de la fonction de répartition.
2. **Corréler.** Deux variables peuvent évoluer ensemble (une bonne année porte à la fois les
   commandes et les prix). La corrélation se règle en rangs (Spearman), appliquée par une copule
   gaussienne ; une matrice incohérente est corrigée, avec un avertissement.
3. **Calculer.** Les relations s'écrivent comme des formules (`chiffre - couts`, `si(stock < 0, …)`).
   Elles passent par un analyseur restreint : seules les opérations arithmétiques et une liste
   fermée de fonctions sont acceptées.
4. **Dérouler dans le temps** (facultatif). Des états évoluent pas à pas (trésorerie mois par
   mois), avec des variables retirées à chaque pas.
5. **Compter.** Distribution du résultat, probabilité de succès avec son intervalle, scénarios
   pessimiste, intermédiaire et optimiste, probabilités conditionnelles.

## Lire les résultats sans se tromper

::: attention
Une probabilité de 71 % avec un intervalle de 70 à 72 % est précise **sur le modèle**. Cette
précision ne dit rien de la justesse des hypothèses. L'intervalle mesure le bruit des tirages,
pas l'erreur du modèle.
:::

- **Scénarios.** Le scénario « pessimiste » est le futur au 10e centile, pas le pire possible :
  un futur sur dix est plus mauvais.
- **Événements rares.** Si l'événement n'apparaît jamais en $n$ tirages, sa probabilité n'est
  pas nulle : elle est inférieure à environ $3/n$ avec 95 % de confiance (règle de trois).
  L'outil indique combien de tirages il faudrait pour une erreur relative de 10 %.
- **Sensibilité.** La corrélation de rangs entre chaque entrée et le résultat dit quelles
  incertitudes comptent. Les indices de Sobol [@saltelli-2008] décomposent la variance du
  résultat entre les entrées. Ils supposent des entrées indépendantes : l'outil le signale
  quand il y a des corrélations.

## La leçon centrale : une hypothèse fragile reste fragile

Pour chaque entrée, l'outil refait la simulation avec **les mêmes tirages** en remplaçant
seulement la loi de cette entrée :

- par la loi de rechange que vous avez indiquée ;
- à défaut, par la même loi décalée d'un écart-type dans le sens défavorable.

La probabilité de succès qui en résulte, comparée à l'originale, désigne le **maillon faible** :
l'hypothèse dont la fausseté ferait le plus de dégâts.

::: fait [sortie du modèle, graine 2027]
Atelier Ferrand : 71 % de succès ; 22 % si les commandes suivent la loi de rechange (PERT 5/35/80).
Théo Brun (trésorerie sur 12 mois) : 83 % ; 22 % si les délais de paiement sont plus longs que prévu.
:::

::: interpretation
Dans les deux cas, une seule hypothèse décide presque tout. Vérifier cette hypothèse vaut plus
que raffiner toutes les autres.
:::

:::: expert
::: formule
Corrélation de Spearman $\rho_s$ convertie en corrélation de la copule gaussienne :
$\rho = 2\sin(\pi\rho_s/6)$. Intervalle de Wilson pour une proportion $\hat p$ sur $n$ tirages.
Indices de Sobol du premier ordre et totaux : estimateurs de Saltelli et de Jansen, avec
$N(k+2)$ évaluations.
:::
::: theorie
Vérifications indépendantes (`tests/test_modelisation_futurs.py`) : moments des huit lois ;
modèle linéaire $Y = X_1 + 2X_2 + 3X_3$ dont l'écart-type vaut $\sqrt{13}$ ; indices de Sobol
connus (9/13 et 4/13) ; croissance déterministe $100 \times 1{,}1^{12}$ ; reproductibilité à
graine égale.
:::
::::

## Ce que l'outil ne fait pas

- Il ne choisit pas les lois à votre place : une plage mal estimée donne un résultat faux, même
  avec un million de tirages.
- Il ne représente pas l'incertitude radicale, celle des événements qu'on n'imagine pas [@knight-1921].
- L'analyse de robustesse change une hypothèse à la fois. Deux hypothèses fausses ensemble peuvent
  faire pire que chacune seule.
