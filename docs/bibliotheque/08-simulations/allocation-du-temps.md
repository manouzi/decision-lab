---
titre: "Répartir un temps limité : le modèle du temps d'Inès"
resume: "Cinq façons de partager 52 semaines entre apprentissages et projets, simulées sur des milliers de futurs : ce que le modèle montre, ce qu'il suppose, et où le classement bascule."
duree: 15
ordre: 10
auteur: "modélisation"
---

::: experience app:/parcours/temps Ouvrir le parcours « Le temps d'Inès »
:::

::: directeur
**Ce que c'est.** Inès Marchal (personnage fictif) dispose de 10 heures par semaine pendant un
an. Elle veut progresser en statistiques, en Python, en apprentissage automatique et en anglais,
et mener trois projets : une certification, une application, un portfolio. Le modèle compare cinq
façons de répartir ce temps, sur 4 000 futurs possibles.
**Pourquoi ça compte.** La même question se pose à une équipe qui partage ses semaines entre
chantiers, ou à un dirigeant qui partage son attention.
**Ce qu'on en retient.** Avec les hypothèses par défaut, se concentrer sur une activité à la fois
l'emporte, de peu sur la réaffectation dynamique. Mais ce classement **dépend d'hypothèses
fragiles** (valeur d'une livraison partielle, coût des changements d'activité) : la carte de
balayage montre où il bascule, et chaque stratégie gagne dans au moins une situation plausible.
:::

## Les cinq stratégies

| Stratégie | Règle |
|---|---|
| Concentration | Une seule activité à la fois : projets par échéance, puis compétences. |
| Répartition uniforme | Temps partagé également entre les activités ouvertes. |
| Réaffectation dynamique | Chaque semaine, tout le temps va à l'activité qui rapporte le plus par heure ; on ne change que si une autre la dépasse nettement (seuil de 25 %), et chaque changement coûte une demi-heure. |
| Alternance | Blocs de 4 semaines, à tour de rôle. |
| Marges | La règle de la concentration, avec 20 % du temps laissé libre. |

La stratégie « marges » reprend l'ordre de la concentration : l'écart entre les deux mesure donc
l'effet de la réserve seule, sans mélanger deux changements.

## Ce que montre la simulation (graine 2027, 4 000 futurs)

::: fait [sortie du modèle, hypothèses par défaut]
| Stratégie | Valeur médiane | 10 % des pires futurs | Meilleure dans | Énergie médiane |
|---|---|---|---|---|
| Concentration | 132 | 87 | 71 % des futurs | 63 |
| Réaffectation dynamique | 124 | 77 | 28 % | 63 |
| Marges | 102 | 71 | 0 % | 68 |
| Alternance | 71 | 62 | 2 % | 68 |
| Uniforme | 59 | 49 | 0 % | 62 |
:::

::: interpretation
La répartition uniforme perd ici parce que les projets d'Inès ne valent presque rien tant qu'ils
ne sont pas finis (25 % de valeur pour une livraison partielle). Sous cette hypothèse, tout
retard coûte cher, et diviser son temps retarde tout. Si une moitié de projet valait la moitié
du projet, le classement changerait : la carte de balayage le montre.
:::

Les stratégies « marges » et « alternance » créent moins de valeur mais gardent plus d'énergie.
Le modèle ne tranche pas cet arbitrage : c'est une question de préférence, portée dans la matrice
de décision.

## Le classement dépend de la situation et de ce qu'on compte

Le parcours propose cinq situations d'Inès au même rang, sans qu'aucune soit « la » réalité. Elles
ont été écrites comme des années plausibles, puis simulées, sans être ajustées pour faire gagner
une stratégie.

::: fait [sortie du modèle, graine 2027, 600 futurs par situation]
| Situation | Meilleure moyenne dans ces conditions |
|---|---|
| Hypothèses de départ | Concentration |
| Échéances strictes, efforts sous-estimés | Concentration |
| Année d'apprentissage (compétences × 3, projets × 0,5) | Indistinct : alternance ≈ réaffectation dynamique |
| Période chargée et imprévisible | Marges |
| Projets longs à rendement différé | Indistinct : alternance ≈ concentration |
:::

::: apprenant
**Pourquoi une stratégie gagne ici et perd là.** La concentration profite de projets qui ne valent
presque rien inachevés : finir vite compte plus que tout avancer. Dès que les compétences pèsent
davantage, il devient rentable d'entretenir plusieurs apprentissages : l'alternance rattrape la
concentration. Quand les imprévus s'accumulent, une semaine pleine déborde et épuise ; la réserve
des marges absorbe le choc. Une même règle d'organisation est donc bonne ou mauvaise selon ce qui
a de la valeur et selon le rythme des imprévus.
:::

La « valeur créée » additionne trois termes dont les poids sont des préférences, réglables au
premier plan du parcours :

$$V = f_p \sum_{\text{projets}} v_j \cdot s_j \cdot r_j + f_c \sum_{\text{compétences}} c_i\,(n_i^{fin} - n_i^{0}) + f_e \cdot \bar E$$

où $s_j$ tient compte du niveau de compétence au moment de la livraison, $r_j$ de la pénalité de
retard (ou de la part inachevée), $\bar E$ est l'énergie moyenne sur l'année (0 à 100). Par
défaut, $f_p = f_c = 1$ et $f_e = 0$. Dans la matrice de décision, la valeur totale n'est pas un
critère à côté de ses composantes : ce serait les compter deux fois.

Sous le tableau des résultats, une ligne indique de quelle hypothèse le classement dépend
surtout. Chaque hypothèse (les préférences de valeur exceptées) varie seule de ± 50 %, avec les
mêmes futurs tirés. On retient celle qui réduit le plus l'avance de la stratégie en tête. Avec les
hypothèses de départ, c'est le rapport entre effort réel et effort estimé : si les projets
prenaient moitié moins de temps que prévu, la réaffectation dynamique passerait devant la
concentration.

## Pourquoi aucune stratégie n'est favorisée par construction

Un modèle peut favoriser une stratégie sans que personne ne l'ait voulu : en choisissant des
paramètres qui lui conviennent. Trois garde-fous :

1. **Cas limites construits.** Pour chaque stratégie, une situation où elle gagne strictement
   (vérifiée par `tests/test_modelisation_allocation.py`) : la concentration quand les projets
   sont gros et ne valent rien inachevés ; l'uniforme quand tout a de la valeur partielle et que
   changer ne coûte rien ; la dynamique quand les valeurs par heure sont très inégales ; l'alternance
   quand la lassitude est forte ; les marges quand les imprévus et la fatigue le sont.
2. **Balayage.** Deux paramètres varient sur une grille ; chaque case indique la stratégie
   gagnante, hachurée si l'écart est inférieur à deux erreurs types (« indiscernable »).
3. **Mêmes futurs pour toutes.** Chaque stratégie affronte exactement les mêmes imprévus et les
   mêmes aléas d'apprentissage (nombres aléatoires communs) : les écarts viennent des stratégies,
   pas du hasard des tirages.

## La moyenne des futurs n'est pas le futur moyen

Dans le futur « moyen » (chaque aléa remplacé par sa moyenne), la stratégie « marges » crée 127
points. En moyenne sur les futurs, elle n'en crée que 102 environ. L'écart vient de ce que la
valeur d'un projet tombe brutalement après l'échéance : un retard coûte plus qu'une avance ne
rapporte. C'est le « défaut des moyennes » décrit par Savage [@savage-2009].

:::: expert
::: theorie
**Apprentissage.** Courbe en S sur l'échelle logit : le logit du niveau croît de $4v$ par heure
productive, où $v$ est la pente au milieu de la courbe. Autre choix : rendements décroissants,
$n \leftarrow n + v(1-n)h$. Les prérequis multiplient la vitesse par $\min(1, n_{pre}/seuil)$,
les synergies l'augmentent.

**Oubli.** Sans pratique suffisante, décroissance exponentielle vers un plancher avec la
demi-vie de la compétence : $n \leftarrow p + (n-p)\,2^{-1/T_{1/2}}$.

**Projets.** L'effort réel est lognormal autour de l'estimation (biais réglable, par défaut
nul, voir l'erreur de planification [@buehler-griffin-ross-1994]). La productivité dépend des
compétences requises, avec un plancher de 30 %. Une livraison après l'échéance perd une part de
sa valeur.

**Énergie.** Elle baisse avec les heures travaillées, le stress des échéances proches et la
lassitude d'une même activité, et remonte avec le repos. Sous 30 %, la semaine compte comme
épuisement.
:::

::: hypothese
Les valeurs attribuées aux projets et aux compétences, la valeur d'une livraison partielle et le
coût d'un changement d'activité sont des intuitions. Elles sont marquées comme telles dans le
fichier de situation (`exemples/parcours-temps/situation.json`), et le parcours demande de les
faire varier.
:::
::::

## Ce que le modèle ne dit pas

- Il ne mesure ni le plaisir, ni le sens, ni l'apprentissage qu'apporte un projet raté.
- Les lois d'apprentissage et d'oubli sont des formes plausibles, non calibrées sur Inès.
- Il ne connaît pas les dépendances à d'autres personnes : un projet qui attend une relecture se
  prête mieux au travail en parallèle que le modèle ne le laisse croire (voir l'expérience 2).
- « Tous les modèles sont faux, certains sont utiles » [@box-1976] : celui-ci sert à voir *de quoi*
  dépend la réponse, pas à la donner.
