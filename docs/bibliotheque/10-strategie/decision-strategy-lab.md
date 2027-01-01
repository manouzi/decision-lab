---
titre: "Construire une stratégie : partir de la fin, garder des portes ouvertes"
resume: "Décomposer un objectif lointain, planifier à rebours, repérer les étapes qui servent à plusieurs chemins, et comparer une stratégie taillée pour un futur à une stratégie qui résiste à plusieurs."
duree: 15
ordre: 10
auteur: "décision"
---

L'Atelier Ferrand[^fictif], une menuiserie de quatre personnes, veut tirer dans cinq ans au moins
40 % de son chiffre d'affaires de la rénovation de menuiseries anciennes. Plusieurs chemins y
mènent : tout miser sur le patrimoine, industrialiser une partie de la production, aller jusqu'à
former des apprentis… ou faire d'abord ce qui sert à tous les chemins et décider plus tard.

[^fictif]: Organisation fictive ; chiffres inventés.

::: experience app:/strategie/exemple/atelier-ferrand--strategie Ouvrir la stratégie de l'Atelier Ferrand dans le Strategy Lab
:::

::: directeur
**Ce que c'est.** Une stratégie relie un objectif lointain à des étapes datées, en tenant compte des
dépendances, des ressources et des futurs possibles. Le Strategy Lab aide à voir plusieurs
trajectoires, ce que chacune exige, et ce que chacune ferme.

**Pourquoi c'est important.** On surestime ce qu'on fera en un an et on sous-estime ce qui peut
changer en cinq. Une stratégie optimisée pour le futur qu'on juge le plus probable peut être très
mauvaise si un autre se réalise ; une stratégie robuste accepte d'être rarement la meilleure pour
n'être jamais catastrophique.

**Quand l'utiliser.** Pour un objectif à plus d'un an, avec des décisions difficiles à défaire
(embaucher, investir, s'engager).
:::

## Partir de la fin

La **planification à rebours** part de l'échéance et remonte : chaque étape reçoit une date de
début *au plus tard*. En comparant avec la date *au plus tôt* (dès que les prérequis sont
terminés), on obtient la **marge** de chaque étape. Le plus long enchaînement fixe la date de fin
la plus précoce possible.

::: attention
Une marge de huit mois sur cinq ans paraît confortable. Mais les durées prévues sont presque
toujours trop optimistes [@buehler-griffin-ross-1994; @flyvbjerg-2006]. La question utile n'est pas
« avons-nous de la marge ? » mais « où placer la marge de sécurité ? ».
:::

## Les étapes qui gardent des portes ouvertes

Une étape présente dans la plupart des trajectoires — la formation à la restauration, le
chantier-pilote avec un architecte — peut être faite sans savoir encore quel chemin on prendra :
c'est une étape **charnière**. À l'inverse, acheter une machine à commande numérique engage
l'atelier dans une seule trajectoire, de façon difficilement réversible.

::: theorie
Garder une option a une valeur quand trois conditions sont réunies : les futurs sont contrastés,
l'engagement est irréversible, et l'on apprendra quelque chose en attendant
[@arrow-fisher-1974; @dixit-pindyck-1994]. Si une trajectoire est la meilleure dans tous les
futurs, attendre ne vaut rien.
:::

Dans l'exemple, faire d'abord le tronc commun puis choisir au mois 12 vaut 63,08 contre 62,75 pour
un engagement immédiat : **à peine 0,3 point**. Avec un retard qui coûterait plus de 3,3 points,
la flexibilité ne vaudrait plus rien. Ce résultat modeste est instructif : garder des options n'est
pas toujours précieux, et le Strategy Lab le montre au lieu de le présumer.

## Optimiser pour un futur, ou résister à plusieurs ?

| Si l'on parie sur… | Trajectoire optimisée | Regret si un autre futur arrive |
|---|---|---|
| forte demande | transmission (atelier-école) | jusqu'à 25 points |
| demande stable | patrimoine d'abord | jusqu'à 15 points |
| crise du bâtiment | industrialiser | jusqu'à 35 points |

La trajectoire « tronc commun puis choix » n'est la meilleure dans aucun futur, mais son plus
gros regret est le plus faible (14 points). C'est la définition d'une stratégie **robuste** au sens
du regret. Une stratégie robuste au sens du pire cas serait, elle, « industrialiser ».

:::: apprenant
**Coût d'opportunité.** Choisir une trajectoire, c'est renoncer à la meilleure des autres. Le Lab
l'affiche en moyenne pondérée : choisir « industrialiser » fait abandonner environ 8 points par
rapport à la meilleure alternative ; choisir « patrimoine d'abord » ne fait rien abandonner *en
moyenne*, mais expose à un regret de 15 points en cas de crise.

::: exercice Conditions d'abandon
Pourquoi fixer une condition d'abandon (« arrêter si moins de trois chantiers en douze mois
viennent du réseau ») *avant* de commencer ?
:::
::: correction
Parce qu'après avoir investi, on a tendance à continuer pour ne pas avoir « perdu » ce qui est
déjà dépensé [@staw-1976; @arkes-blumer-1985]. Une règle décidée à froid protège de cette
escalade d'engagement.
:::
::::

:::: expert
- Planification : méthode du chemin critique sur le graphe orienté acyclique des étapes
  (détection des cycles, au plus tôt par tri topologique, au plus tard à rebours depuis
  l'échéance, plus long chemin pondéré par les durées). Vérifiée sur un cas calculé à la main.
- Charge : heures réparties uniformément sur la durée de chaque étape, au plus tôt ; les mois
  au-dessus de la capacité sont signalés.
- Capacités par horizon (6 mois, 1, 3, 5 ans) : niveau actuel plus les apports des étapes
  terminées, réussite supposée.
- Optionalité d'une étape : nombre de trajectoires qui la contiennent et nombre d'étapes qu'elle
  rend possibles (descendants dans le graphe). Charnière : au moins trois quarts des trajectoires.
- Robustesse : table trajectoires × scénarios, maximin, regret minimax, valeur espérée ; valeur
  d'option à une période (même calcul que « attendre ou décider » du Decision Studio).
::::

::: interpretation
Une bonne stratégie tient en peu de mots : un diagnostic, une orientation, des actions cohérentes
[@rumelt-2011]. Le Strategy Lab ne remplace pas ce travail ; il rend visibles les dépendances, les
engagements irréversibles et les futurs dans lesquels une stratégie échouerait.
:::

## Limites

- Les valeurs par scénario sont des jugements collectifs, pas des prévisions.
- Les durées sont supposées connues ; en réalité elles sont incertaines et corrélées.
- En cinq ans, de nouvelles options apparaîtront : les points de réévaluation servent à les
  intégrer.
