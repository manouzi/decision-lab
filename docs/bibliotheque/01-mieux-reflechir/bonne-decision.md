---
titre: "Qu'est-ce qu'une bonne décision ?"
resume: "Une bonne décision peut mal finir, et une mauvaise réussir : apprendre à juger le choix plutôt que le hasard."
duree: 15
ordre: 10
auteur: "pédagogie"
---

Inès Marchal[^fictif] a refusé une offre d'emploi bien payée pour poursuivre une formation.
Six mois plus tard, l'entreprise qui lui faisait l'offre est rachetée et l'équipe licenciée.
Tout le monde la félicite d'avoir « bien décidé ». Pourtant, elle n'en savait rien au moment
de choisir. Si l'entreprise avait prospéré, aurait-elle *mal* décidé ?

Cette page pose la distinction qui traverse tout le laboratoire : la **qualité d'une décision**
n'est pas la **qualité de son résultat**.

[^fictif]: Inès Marchal est un personnage fictif, utilisé dans tous les exemples de Decision Lab.

::: directeur
Une décision se juge sur ce que vous saviez, ce que vous pouviez apprendre à un coût raisonnable,
les options que vous avez envisagées et la façon dont vous les avez comparées — pas sur ce qui
est arrivé ensuite. Le résultat dépend aussi du hasard et des choix des autres.

**Pourquoi c'est important.** Si vous jugez vos décisions à leur résultat, vous apprenez du
bruit : vous renforcez des paris chanceux et abandonnez de bons raisonnements malchanceux.

**Quand l'utiliser.** À chaque bilan : après un échec *comme* après un succès. La question utile
n'est pas « est-ce que ça a marché ? », mais « qu'est-ce que je savais, et qu'aurais-je pu savoir ? ».
:::

## Deux axes, quatre cases

Croisons la qualité du processus et la qualité du résultat.

| | Résultat favorable | Résultat défavorable |
|---|---|---|
| **Bon processus** | Mérite, en partie | Malchance |
| **Mauvais processus** | Chance | Conséquence prévisible |

Deux cases sont trompeuses : la *chance* (un mauvais processus qui réussit) nous apprend à
recommencer une erreur ; la *malchance* (un bon processus qui échoue) nous pousse à abandonner
une méthode saine.

:::: apprenant
Imaginez un dé à six faces. On vous propose de parier 10 € : vous gagnez 30 € si le dé
tombe sur 1 ou 2, et perdez votre mise sinon. Votre espérance de gain est de
30 × 2/6 − 10 = 0 €, un pari neutre. Avec un gain de 40 €, le pari devient favorable
(40 × 2/6 − 10 ≈ +3,33 €) : l'accepter est un bon choix **même si le dé tombe sur 5**.

Le lancer unique ne dit presque rien de la qualité du choix. Ce qui la révèle, c'est la
*répétition* : sur cent paris identiques, le bon choix gagne en moyenne. Or la plupart des
décisions de vie ne se répètent pas — d'où la tentation de juger au résultat.

::: experience app:/experiences Le même choix, mille fois
Rejouez une même décision sur de nombreux tirages et regardez la distribution des résultats :
la variabilité d'un seul essai devient visible.
:::

### Ce qui fait un bon processus

Les praticiens de l'analyse de décision [@howard-1988; @hammond-keeney-raiffa-1999] s'accordent
sur quelques éléments, que Decision Lab reprend :

1. **Le bon cadrage** : la question posée est-elle la bonne ? Quel est l'horizon ?
2. **Des options réelles** : plus de deux, dont au moins une que l'on n'avait pas envisagée d'emblée.
3. **Une information proportionnée** : ce qui pourrait changer la décision, et rien de plus.
4. **Des valeurs explicites** : ce qui compte pour vous, et combien.
5. **Un raisonnement sain** : les conséquences de chaque option, avec leur incertitude.
6. **L'engagement** : une décision non suivie d'action n'est qu'une intention.

::: fait
Juger une décision d'après son issue est un biais documenté : à information identique, des
participants évaluent plus sévèrement une décision médicale lorsqu'on leur dit qu'elle a mal
tourné [@baron-hershey-1988]. Connaître l'issue fait aussi paraître celle-ci plus prévisible
qu'elle ne l'était — le biais rétrospectif [@fischhoff-1975].
:::
::::

## Ce que le résultat apprend quand même

Il serait faux d'en conclure que le résultat n'apporte rien. Un résultat est un **indice** sur
la qualité du processus, pas un verdict. Une série d'échecs dans des situations semblables
est un signal ; un échec isolé dans une situation incertaine l'est beaucoup moins.

::: interpretation
Dans Decision Lab, le journal des décisions enregistre *avant* le résultat ce que vous saviez,
ce que vous attendiez et avec quelle confiance. C'est la seule façon fiable de séparer plus tard
le processus de l'issue : la mémoire, elle, réécrit le passé.
:::

:::: expert
### Formalisation

Notons $a$ l'action choisie, $\theta$ l'état du monde inconnu, $u(a, \theta)$ l'utilité du
résultat. Un bon choix au sens de l'analyse de décision maximise l'utilité espérée sous les
croyances disponibles au moment $t$ :

$$a^* = \arg\max_a \; \mathbb{E}[\, u(a, \theta) \mid \text{information disponible en } t \,]$$

Le résultat observé $u(a^*, \theta_{\text{réel}})$ est **un seul tirage** de cette distribution.
Juger $a^*$ sur ce tirage revient à estimer une moyenne avec un échantillon de taille 1.

::: theorie
Le cadre de l'utilité espérée (von Neumann–Morgenstern, Savage) est normatif : il dit comment
un agent cohérent *devrait* choisir, pas comment les gens choisissent. La théorie des
perspectives [@kahneman-tversky-1979] décrit des écarts systématiques à ce cadre.
:::

### Hypothèses nécessaires

- Les options et les états du monde sont énumérables (souvent faux : voir [[incertitude-radicale]]).
- Les croyances peuvent s'exprimer en probabilités, même grossières.
- Les préférences sont assez stables pendant la durée de la décision.

### Limites et erreurs à éviter

- **Se cacher derrière le processus.** « J'ai bien décidé, c'est la faute du hasard » est
  une excuse commode. Un processus se juge aussi à sa capacité à anticiper les issues possibles :
  l'issue défavorable était-elle envisagée, et avec quelle probabilité ?
- **La fausse précision.** Une espérance calculée avec des probabilités inventées n'est pas
  plus solide que ces probabilités. Une conclusion n'est jamais plus solide que son hypothèse
  la plus fragile.
- **L'oubli des valeurs.** Maximiser une grandeur mesurable (argent, temps) peut trahir ce qui
  compte vraiment. Les critères qualitatifs ne se convertissent pas en nombre sans décision explicite.

### Alternatives

Quand les probabilités sont introuvables, d'autres critères existent : robustesse
(choisir ce qui reste acceptable dans la plupart des scénarios), réversibilité
(préférer ce qui peut être défait, voir [[reversibilite]]), ou [[marge-securite|marges de sécurité]].
La recherche sur les heuristiques montre que des règles simples peuvent rivaliser avec des
calculs élaborés dans des environnements très incertains [@gigerenzer-gaissmaier-2011].
::::

## Exercice

::: exercice Décision ou résultat ?
Pour chaque situation, dites si l'on juge la décision ou le résultat, et ce qu'il faudrait
savoir de plus pour juger la décision.

1. « Théo a eu raison d'investir dans cette action : elle a doublé. »
2. « L'Atelier Ferrand a eu tort de refuser ce client : un concurrent l'a pris et a grossi. »
3. « J'ai pris le train plutôt que la voiture, il y a eu une grève : mauvaise décision. »
:::

::: correction
Les trois phrases jugent **le résultat**. Pour juger la décision, il faudrait savoir :
(1) ce que Théo savait de l'action, la part de son épargne engagée et le risque accepté ;
(2) ce que le client aurait coûté à l'Atelier (capacité, marge, risque de dépendance) et ce
que l'on pouvait prévoir de sa croissance ; (3) si la grève était annoncée au moment du choix,
et quelles options de repli existaient. Remarquez que dans le cas 3, même une grève connue
pouvait laisser le train préférable.
:::

## Pour aller plus loin

Pour l'apprentissage par la pratique, l'idée de traiter chaque décision comme un pari est
développée par Annie Duke [@duke-2018]. Sur la mesure de la qualité des prévisions et la
[[calibration]], voir les travaux de Tetlock [@tetlock-2005; @tetlock-gardner-2015].
Dans ce laboratoire, continuez avec le [[biais-resultat|biais de résultat]] et le
[glossaire](../18-glossaire/).
