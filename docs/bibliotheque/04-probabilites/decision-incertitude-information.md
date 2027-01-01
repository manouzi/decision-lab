---
titre: "Décider sans connaître l'avenir, et savoir combien vaut une information"
resume: "Pire cas, regret, valeur espérée, arbres de décision et valeur de l'information : des attitudes différentes face à l'incertitude, et un plafond à ce qu'il faut payer pour en savoir plus."
duree: 15
ordre: 20
auteur: "décision"
---

Inès[^fictif] ne sait pas si les mois qui viennent seront calmes, chargés, ou bouleversés par un
projet qui dérape. Pour chacun de ces trois futurs, elle estime sa satisfaction à douze mois selon
la stratégie choisie. Quelle stratégie retenir ?

[^fictif]: Personnage et chiffres fictifs.

::: experience app:/studio/exemple/parcours-temps--decision?vue=incertitude Ouvrir le tableau d'Inès (onglet « Sous incertitude »)
:::

::: directeur
**Ce que c'est.** Plusieurs règles pour choisir quand on ne sait pas quel futur se réalisera :
juger sur le pire cas, sur le meilleur, sur la moyenne, ou chercher à minimiser son plus gros
regret. Et un calcul qui dit combien vaut, au plus, le fait d'en savoir plus avant de décider.

**Pourquoi c'est important.** Ces règles désignent souvent des options différentes. Ce n'est pas
une erreur : elles traduisent des attitudes différentes face au risque. Les voir côte à côte évite
de croire qu'il existe « la » bonne réponse.

**Quand l'utiliser.** Avant une décision dont le résultat dépend fortement d'événements que vous
ne contrôlez pas, et surtout avant de payer pour une étude, un test ou un délai.
:::

## Cinq règles, cinq options

Sur le tableau d'Inès, chaque règle retient une stratégie différente :

| Règle | Idée | Retenue dans l'exemple |
|---|---|---|
| Pire cas (maximin) | prudence maximale | conservation de marges |
| Meilleur cas (maximax) | optimisme maximal | priorisation dynamique |
| Moyenne simple (Laplace) | futurs également probables | conservation de marges |
| Valeur espérée | moyenne pondérée par les probabilités | priorisation dynamique |
| Regret maximal minimal (Savage) | éviter le plus gros « si j'avais su » | alternance par périodes |

Le **regret** d'une option dans un futur est l'écart avec ce qu'aurait donné la meilleure option
dans ce même futur. La règle du regret minimax retient l'option dont le pire regret est le plus
petit.

::: attention
La valeur espérée suppose des probabilités. Celles d'Inès sont marquées « intuition » : le calcul
est exact, mais il n'est jamais plus solide que ces probabilités. C'est la règle du maillon faible
affichée partout dans le laboratoire.
:::

## Combien vaut une information ?

Si Inès savait à l'avance quel futur se réalisera, elle choisirait la meilleure stratégie pour ce
futur. La différence entre cette situation idéale et son meilleur choix actuel est la **valeur
espérée de l'information parfaite** [@howard-1966]. Dans l'exemple : 64,7 contre 59,5, soit
5,2 points. C'est un plafond : aucune étude, aucun test, aucun délai ne vaut plus.

Une information réelle est imparfaite. Tenir un journal d'énergie pendant un mois donne un
signal qui se trompe parfois. Sa valeur se calcule en mettant à jour les probabilités par la
règle de Bayes [@bayes-1763], puis en regardant si le signal change le choix : ici, environ
1,6 point, soit 30 % de l'information parfaite.

:::: apprenant
**Calcul à la main, sur un cas minimal.** Deux options, deux futurs également probables. L'option
A rapporte 100 ou −20 ; l'option B rapporte 40 dans les deux cas. Sans information, les deux
valent 40 en moyenne. Avec une information parfaite, on choisirait A dans le premier futur (100)
et B dans le second (40) : moyenne 70. L'information parfaite vaut donc 30.

Avec un signal fiable à 80 % : si le signal annonce le premier futur, la probabilité de ce futur
devient 0,8, et A vaut 0,8 × 100 + 0,2 × (−20) = 76 ; sinon elle devient 0,2 et B (40) l'emporte.
Moyenne : 0,5 × 76 + 0,5 × 40 = 58. Le signal vaut 58 − 40 = 18, soit 60 % de l'information
parfaite. Ces valeurs sont vérifiées par les tests automatiques du laboratoire.

::: exercice Une information intéressante mais sans valeur
Si une option est la meilleure dans tous les futurs, combien vaut l'information parfaite ?
:::
::: correction
Zéro. Une information qui ne peut changer aucun choix ne vaut rien pour cette décision, même si
elle est intéressante.
:::
::::

## Arbres de décision et décisions irréversibles

Un arbre alterne les **décisions** (carrés) et le **hasard** (cercles). On le calcule à rebours :
à chaque cercle, moyenne pondérée ; à chaque carré, la meilleure branche [@howard-1988]. Dans
l'exemple, Inès hésite à s'inscrire tout de suite à une formation non remboursable, ou à attendre
deux mois en observant son énergie. Les deux branches valent 56 et 55,06 : l'écart est bien plus
petit que l'imprécision des nombres. Le Studio le signale : la conclusion peut s'inverser avec un
coût d'attente à peine différent.

::: theorie
Quand une décision est irréversible et que l'incertitude se lèvera avec le temps, attendre a une
valeur propre, appelée valeur d'option [@arrow-fisher-1974; @dixit-pindyck-1994]. Le Studio en
donne une version à une période : attendre vaut la peine tant que son coût reste inférieur à la
valeur de l'information qu'on obtiendra en attendant.
:::

:::: expert
- Regret : $R_{ij} = \max_k G_{kj} - G_{ij}$ ; Hurwicz : $\alpha \max_j G_{ij} + (1-\alpha)\min_j G_{ij}$,
  avec les valeurs de $\alpha$ où le choix bascule.
- $\text{EVPI} = \sum_j p_j \max_i G_{ij} - \max_i \sum_j p_j G_{ij}$.
- $\text{EVSI} = \sum_k P(k)\, \max_i \sum_j P(j \mid k)\, G_{ij} - \max_i \sum_j p_j G_{ij}$, avec
  $P(j \mid k) \propto P(k \mid j)\, p_j$ ; toujours $0 \le \text{EVSI} \le \text{EVPI}$.
- Attente à une période : $V_{attendre} = q\,(\text{EVPI} + V_0) + (1-q)\,V_0 - c$, d'où un coût
  seuil $q \cdot \text{EVPI}$.
- Tous ces calculs supposent la neutralité face au risque ; une personne prudente pondère
  davantage les pertes.
::::

## Limites

- Les futurs listés ne sont pas tous les futurs possibles.
- Les probabilités et la fiabilité du signal sont elles-mêmes incertaines ; faites-les varier.
- Une valeur espérée se réalise en moyenne sur de nombreuses décisions ; pour une décision unique
  et lourde, le pire cas mérite souvent plus d'attention.
