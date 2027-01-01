---
titre: "Structurer une décision sans tout transformer en score"
resume: "Question, options, critères, contraintes et préférences : comment les séparer, puis comparer plusieurs méthodes plutôt que d'en croire une seule."
duree: 15
ordre: 10
auteur: "décision"
---

Inès Marchal[^fictif] dispose d'environ dix heures par semaine pour trois compétences et deux
projets. Elle hésite entre cinq façons de répartir son temps : se concentrer sur un projet,
répartir uniformément, prioriser chaque semaine, alterner par périodes, garder des marges.
Elle pourrait attribuer une note à chacune et prendre la plus haute. Cette page explique
pourquoi c'est un point de départ utile… et un point d'arrivée dangereux.

[^fictif]: Inès Marchal est un personnage fictif ; toutes les valeurs de cet exemple sont inventées.

::: experience app:/studio/exemple/parcours-temps--decision Ouvrir la décision d'Inès dans le Decision Studio
:::

::: directeur
**Ce que c'est.** Structurer une décision, c'est séparer ce qui est souvent mélangé : la question,
les options, les critères, les **contraintes** (ce qui est inacceptable) et les **préférences**
(ce qui compte plus ou moins).

**Pourquoi c'est important.** Un score unique cache des choix discutables : comment on a converti
des impressions en nombres, quel poids on a donné à chaque critère, quelles options on a oubliées.
Regarder la même décision avec plusieurs méthodes montre si la conclusion tient ou si elle dépend
d'un réglage arbitraire.

**Quand l'utiliser.** Dès qu'il y a au moins deux options et plusieurs critères qui tirent dans
des sens différents. La question finale à se poser : *qu'est-ce qui devrait être différent pour
que je choisisse une autre option ?*
:::

## Une contrainte n'est pas un poids

Inès refuse toute stratégie qui lui donnerait plus d'une chance sur quatre de s'épuiser. Ce n'est
pas une préférence que l'on pourrait compenser par beaucoup de projets livrés : c'est une limite.
Dans le Decision Studio, une **contrainte éliminatoire** retire l'option avant tout calcul ; un
**poids** dit seulement l'importance relative d'un critère.

::: attention
Confondre les deux produit des décisions que l'on regrette : une option « excellente en moyenne »
peut violer une limite à laquelle on tient absolument. Inversement, transformer une simple
préférence en contrainte élimine des options qui auraient mérité d'être discutées.
:::

## Ce qui ne se compte pas reste qualitatif

« Cohérence avec ses valeurs » n'a pas d'unité. Le Studio ne convertit **jamais** un critère
qualitatif en nombre : il l'affiche à côté des scores, comme un élément à discuter. Un critère
**ordinal** (faible < moyen < élevé) sert aux méthodes qui n'ont besoin que d'un ordre ; il n'entre
dans une somme pondérée que si l'utilisateur accepte explicitement de traiter ses niveaux comme
également espacés — une hypothèse, affichée comme telle.

## Plusieurs méthodes, plusieurs idées du « bon choix »

| Méthode | Idée | Ce qu'elle suppose |
|---|---|---|
| Somme pondérée | tout se compense | un point perdu ici se rachète ailleurs |
| Pareto | sans aucun poids, qui n'est battu partout par personne ? | rien sur l'importance des critères |
| Surclassement (type ELECTRE, simplifié) | une majorité de critères doit soutenir l'option, aucun ne doit s'y opposer fortement | des seuils de majorité et de veto |
| Lexicographique | le critère prioritaire d'abord | un ordre strict des critères |
| Seuils de satisfaction | chercher une option *suffisante* | des niveaux d'aspiration |

::: theorie
La somme pondérée est la forme la plus simple d'un modèle de valeur additif, étudié en détail
par la théorie de la décision multicritère [@keeney-raiffa-1976]. Son additivité suppose une
forme d'indépendance entre critères : la valeur d'un gain sur un critère ne doit pas dépendre du
niveau atteint sur les autres. Les méthodes de surclassement et les règles lexicographiques ont
été développées justement pour les situations où l'on refuse cette compensation.
:::

Dans l'exemple d'Inès, dont les évaluations viennent de la simulation sur douze mois, deux
stratégies sont éliminées par son engagement de livrer au moins un projet (répartition uniforme,
alternance). Parmi les trois qui restent, la somme pondérée et la règle lexicographique retiennent
« concentration », mais le surclassement laisse les trois non surclassées, et les tirages de poids
ne placent « concentration » première qu'environ une fois sur deux. **Ce désaccord est une
information** : le choix dépend de l'idée que l'on se fait d'un bon compromis, pas seulement des
chiffres.

:::: apprenant
**Pourquoi la normalisation compte.** Pour additionner des heures et des probabilités, on ramène
chaque critère entre 0 (pire valeur observée) et 1 (meilleure). Conséquence surprenante : ajouter
une option très mauvaise sur un critère *change les scores de toutes les autres*, parce que
l'échelle s'étire. Un poids mesure donc l'importance d'un écart *entre la pire et la meilleure
option présente*, pas l'importance du critère « en soi ».

::: exercice Une tête fragile
Avec les poids proposés (compétences 30 %, projets 30 %, énergie 20 %, regret 10 %, épuisement 10 %),
« concentration » est en tête de la somme pondérée. De combien faut-il augmenter le seul poids de
l'énergie pour que « conservation de marges » passe devant ?
:::
::: correction
De 20 % à environ 21,4 %. Un écart aussi petit est bien inférieur à la précision avec laquelle
quiconque peut fixer un poids : la somme pondérée ne départage pas vraiment ces deux stratégies.
La vue « Et si… ? » du Studio le montre directement, et les tirages de poids le confirment
(environ 53 % contre 30 %).
:::
::::

::: attention
Le Studio a détecté que « projets livrés » et « regret moyen » classent les options exactement de la
même façon (corrélation des rangs égale à 1 sur ces cinq stratégies). Ici, c'est explicable : le
regret est surtout fait de projets non livrés. Garder les deux revient à compter deux fois les
projets. C'est une question à trancher par l'utilisatrice, pas par le calcul.
:::

## Quand le classement change-t-il ?

La **sensibilité des poids** fait varier un poids de 0 à 100 % (les autres gardant leurs
proportions) et repère le **poids de bascule** où l'option en tête change. Les **tirages de poids**
(analyse d'acceptabilité stochastique) font bouger tous les poids à la fois et comptent la
fréquence à laquelle chaque option finit à chaque rang. La graine du tirage est affichée : le
résultat est reproductible.

## Qu'est-ce qui devrait être différent ?

C'est la vue centrale du Studio. Pour chaque option non retenue, elle montre le plus petit
changement d'un poids, ou d'une évaluation, qui la placerait en tête — et les contraintes qui
l'éliminent. Si ces changements vous paraissent plausibles, votre choix est fragile. S'ils sont
absurdes (une probabilité supérieure à 1, une énergie de 130 sur 100), il est robuste.

:::: expert
**Calculs.** Score $S_i = \sum_j w_j u_{ij}$ avec $u_{ij}$ normalisé entre les bornes observées
(intervalles d'incertitude compris). Si le poids du critère $k$ vaut $t$ et que les autres gardent
leurs proportions, $S_i(t) = A_i t + B_i$ : les bascules sont les intersections de droites, et
l'ensemble des $t$ où une option est en tête est un intervalle (intersection de demi-droites).
La valeur d'évaluation nécessaire est trouvée par dichotomie **avec recalcul complet**, car
modifier une évaluation peut déplacer les bornes de normalisation ; la recherche reste dans le
domaine déclaré du critère (par exemple $[0, 1]$ pour une probabilité).

**Tirages de poids.** Poids selon une loi de Dirichlet, soit uniforme sur le simplexe (aucune
préférence), soit concentrée autour des poids saisis ; évaluations tirées en loi triangulaire
dans leur intervalle ; contraintes vérifiées sur les valeurs tirées. Précision affichée : deux
écarts-types binomiaux de Monte-Carlo.

**Surclassement.** Concordance $C(a,b) = \sum_{j : a_j \ge b_j} w_j$ ; discordance
$D(a,b) = \max_j (b_j - a_j)^+ / \text{étendue}_j$ ; $a$ surclasse $b$ si $C \ge c^*$ et
$D \le d^*$. Version simplifiée, sans seuils d'indifférence ni de préférence par critère.

**Comparaisons par paires.** Poids = vecteur propre principal de la matrice de jugements ;
indice de cohérence $(\lambda_{max} - n)/(n - 1)$ rapporté à l'indice aléatoire tabulé par Saaty.
Les tests comparent $\lambda_{max}$ à sa forme fermée pour une matrice $3 \times 3$.

**Redondance.** Corrélation des rangs entre critères sur les options présentes, avec un
avertissement dès qu'il y a peu d'options : avec cinq options, une corrélation forte peut
apparaître par hasard.
::::

::: interpretation
Un modèle linéaire simple, même avec des poids imparfaits, fait souvent mieux que le jugement
global non structuré [@dawes-1979]. Mais il ne contient que ce qu'on y a mis. Le Studio ne dit pas
quoi choisir : il montre ce qu'impliquent vos critères, vos poids et vos contraintes, et ce qu'il
faudrait croire pour choisir autrement.
:::

## Limites

- Les évaluations d'Inès viennent d'une simulation : elles héritent de toutes ses hypothèses
  (voir le chapitre sur les simulations). Les intervalles vont de 10 % à 90 % des futurs tirés.
- Aucune méthode ne détecte une option oubliée : la qualité des options compte plus que la
  finesse du calcul [@hammond-keeney-raiffa-1999].
- La corrélation entre critères dépend des options présentes ; elle pose une question, elle ne
  prouve pas une redondance.
