---
titre: "Trois expériences : le groupe, la coopération, l'information"
resume: "Quand chacun optimise pour soi, quand on se recroise, quand il faut choisir entre chercher encore et décider : trois petites simulations pour éprouver son intuition avant de lire les résultats."
duree: 15
ordre: 30
auteur: "décision"
---

Ces trois expériences suivent le même déroulé : un problème, une prédiction à noter **avant**
de simuler, des paramètres à faire varier, puis les mécanismes et une application concrète.
Prédire d'abord permet de voir où son intuition se trompe ; lire la réponse d'abord ne le
permet pas.

## Expérience 4 : quand chacun optimise pour soi

::: experience app:/studio/experience/collectif Ouvrir l'expérience 4
:::

::: directeur
**Ce que c'est.** Deux situations où des choix individuellement raisonnables produisent un
mauvais résultat collectif : une route qui ralentit quand elle est fréquentée, et une ressource
commune qui se renouvelle.
**Pourquoi ça compte.** Beaucoup de ressources d'une équipe sont communes sans qu'on le voie :
l'attention, un budget, un outil partagé.
**Ce qu'on en retient.** L'équilibre qui s'installe n'est pas forcément le meilleur ; il
persiste parce que personne n'a intérêt à en sortir seul.
:::

Sur la route, chacun compare sa propre durée, sans compter le ralentissement qu'il impose aux
autres. L'exemple est dû à Pigou [@pigou-1920] : avec un ralentissement linéaire, la durée
moyenne à l'équilibre vaut 4/3 de la durée minimale. La simulation retrouve ce rapport, qui se
calcule à la main : à l'équilibre, tout le monde prend la route partagée (durée 1) ; au mieux,
la moitié seulement la prend, pour une durée moyenne de 0,5 × 0,5 + 0,5 × 1 = 0,75.

La ressource commune suit une croissance logistique. Un usager « libre » garde tout le gain de
ce qu'il prélève, mais ne supporte qu'une part de la baisse du stock : il prélève donc de plus en
plus, jusqu'à l'effondrement. C'est la « tragédie des communs » [@hardin-1968]. Elle n'est
pourtant pas une fatalité : des communautés réelles gèrent durablement leurs ressources par des
règles qu'elles se donnent et font respecter [@ostrom-1990]. La simulation montre aussi la
difficulté : un usager libre parmi des coopérants gagne plus qu'eux, tant que la ressource tient.

## Expérience 8 : coopérer ou trahir, quand on se recroise

::: experience app:/studio/experience/cooperation Ouvrir l'expérience 8
:::

Dans le dilemme du prisonnier, trahir rapporte toujours plus sur un coup isolé, et pourtant deux
traîtres gagnent moins que deux coopérants. Quand la partie se répète, des stratégies
réciproques deviennent payantes : c'est le résultat des tournois organisés par Axelrod
[@axelrod-1984], que l'expérience permet de rejouer avec huit stratégies, du bruit et une
dynamique de population.

::: attention
Le vainqueur d'un tournoi dépend des stratégies présentes. Retirez les stratégies naïves, ajoutez
du bruit ou raccourcissez les parties : le classement change. « Donnant-donnant » n'est pas la
meilleure stratégie dans l'absolu ; elle s'en sort bien dans beaucoup d'environnements.
:::

## Expérience 9 : décider vite, ou chercher encore ?

::: experience app:/studio/experience/information Ouvrir l'expérience 9
:::

Premier cas : des options arrivent une par une et toute option refusée est perdue. Pour
maximiser la chance de prendre la meilleure, la règle connue consiste à observer environ n/e
options (37 %) sans choisir, puis à prendre la première qui bat toutes les précédentes ; la
chance de réussite tend alors vers 1/e. Si l'on vise une option *bonne* plutôt que *la
meilleure*, ou si chercher coûte, il vaut mieux s'arrêter beaucoup plus tôt.

Second cas : chaque essai coûte et fournit une mesure bruitée. La valeur de l'information croît
avec le nombre d'essais, mais de moins en moins vite, et reste sous le plafond de l'information
parfaite [@howard-1966]. Le bon nombre d'essais est celui où l'essai suivant coûte plus qu'il ne
rapporte. La valeur exacte se calcule par la loi normale ; une simulation indépendante la
vérifie à l'écran.

::: exercice Coopérer à moitié
Dans l'expérience 4, réglez la part des usagers qui respectent le quota à 50 %. La ressource
tient-elle ? Qui gagne le plus en cumulé : le coopérant ou l'usager libre ? Que faudrait-il
changer pour que respecter le quota soit aussi l'intérêt de chacun ?
:::
::: correction
Avec ces réglages, la ressource s'effondre tout de même, un peu plus tard, et l'usager libre
gagne davantage en cumulé. La coopération partielle ne suffit pas quand les autres surenchérissent :
il faut une règle qui s'applique à tous (quota commun contrôlé, sanction graduée, droit d'accès),
ce qui rejoint les principes observés par Ostrom.
:::

