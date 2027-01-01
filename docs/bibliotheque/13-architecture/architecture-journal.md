---
titre: "Le journal des décisions et la calibration"
resume: "Consigner une décision avec des prévisions chiffrées, puis apprendre de l'écart entre prévision et réalité, sans juger une décision à son seul résultat."
duree: 15
ordre: 20
auteur: "architecture"
---

::: directeur
**À quoi cela sert ?** À apprendre de ses décisions sans se laisser tromper par
leurs résultats. Une bonne décision peut mal tourner (malchance) ; une mauvaise peut
réussir (chance) : juger une décision à son seul résultat est une erreur fréquente [@duke-2018]. Pour faire la différence, il faut avoir écrit, **au moment de
décider**, ce que l'on savait, ce que l'on supposait et ce que l'on attendait.

**Dans quelle situation ?** Toute décision qui compte et dont on connaîtra l'issue :
accepter une mission, changer de tarif, déménager, lancer un projet.

**Ce que fait le journal :** il conserve la décision telle qu'écrite (les modifications
ultérieures gardent l'ancienne version), rappelle la date de réévaluation, compare la
prévision et la réalité, puis propose un questionnaire qui aide à distinguer six cas :
bonne décision et mauvais résultat, mauvaise décision et bon résultat, hypothèse
incorrecte, information imprévisible, erreur de raisonnement, changement de contexte.
Le questionnaire ne tranche pas : il montre ses règles et vous laisse conclure.
:::

::: apprenant
## Des prévisions qu'on peut vérifier
Au lieu de « je pense que ça va marcher », on écrit :
**P(la mission est prolongée) = 60 % d'ici le 30 juin**. Cette phrase sera, à la date
dite, clairement vraie ou fausse. Une prévision floue ne peut pas être évaluée.

## Le score de Brier
Pour chaque prévision résolue, on calcule l'écart au carré entre la probabilité annoncée
et ce qui s'est passé (1 si l'événement est survenu, 0 sinon). Exemple : annoncer 60 %
pour un événement survenu coûte (0,6 − 1)² = 0,16 ; annoncer 30 % pour un événement
survenu coûte (0,3 − 1)² = 0,49. La moyenne de ces écarts est le **score de Brier** [@brier-1950] :
0 est parfait ; répondre toujours 50 % donne 0,25.

## La calibration
Être **bien calibré**, c'est que parmi toutes vos prévisions à 70 %, environ 70 %
se réalisent. La **courbe de calibration** place vos probabilités annoncées en abscisse
et les fréquences observées en ordonnée : idéalement, les points suivent la diagonale.

## Pourquoi attendre d'avoir beaucoup de prévisions
Avec cinq prévisions à 70 %, obtenir 2 ou 5 réussites arrive très souvent par simple
hasard. Chaque point de la courbe porte donc un **intervalle de Wilson à 95 %** : tant
qu'il croise la diagonale, l'écart peut n'être que du bruit. La courbe n'est affichée
qu'à partir de 20 prévisions résolues, avec un avertissement tant qu'il y en a moins de 100.

## S'entraîner sans attendre
Vos vraies décisions mettront des mois à se résoudre. Les **exercices de calibration**
(bouton « S'entraîner » du journal) posent des questions dont la réponse est connue et
stable : calculs, définitions du Système international d'unités, résolutions de l'Union
astronomique internationale, dates figurant dans le titre officiel d'un texte de loi. Deux
formats : « vrai ou faux » avec votre confiance (de 50 % à 100 %), et des intervalles où la
vraie valeur doit se trouver avec 80 % de chances. Des intervalles trop étroits sont
l'expression la plus courante de l'excès de confiance, que la recherche appelle
*surprécision* [@moore-healy-2008]. Ces scores sont tenus à part : ils n'entrent jamais
dans la calibration de vos décisions.

## Essayez
Installez les exemples fictifs (Théo Brun, graphiste indépendant inventé pour
l'occasion), ouvrez « Calibration de mes prévisions », puis décochez « inclure les
exemples fictifs » : sans données personnelles, il n'y a rien à mesurer — c'est voulu.
:::

::: expert
## Définitions exactes

N prévisions binaires, probabilité annoncée fᵢ, issue oᵢ ∈ {0, 1}.

- Brier [@brier-1950] : BS = (1/N) Σ (fᵢ − oᵢ)².
- Décomposition de Murphy [@murphy-1973], en regroupant les prévisions par valeur annoncée identique
  (classe k : effectif nₖ, fréquence observée ōₖ ; ō fréquence globale) :
  fiabilité REL = (1/N) Σ nₖ (fₖ − ōₖ)², résolution RES = (1/N) Σ nₖ (ōₖ − ō)²,
  incertitude UNC = ō(1 − ō), et **BS = REL − RES + UNC exactement**.
- Intervalle de Wilson [@wilson-1927] : centre (p̂ + z²/2n)/(1 + z²/n), demi-largeur
  z/(1 + z²/n) · √(p̂(1 − p̂)/n + z²/4n²), z = 1,96.

**Vérification.** Les tests comparent le score et sa décomposition à un calcul fait à
la main (f = 0,7 0,7 0,2 0,2 0,2 ; o = 1 0 0 0 1 : BS = 0,26 ; REL = 2/75 ; RES = 1/150 ;
UNC = 0,24), vérifient l'identité sur 500 prévisions aléatoires, et comparent Wilson à
l'implémentation indépendante de SciPy (`binomtest(...).proportion_ci(method="wilson")`).

**Hypothèses.** Événements binaires, résolus sans ambiguïté ; probabilités notées avant
l'issue (l'historique des révisions permet de le contrôler) ; prévisions traitées
comme indépendantes, ce qui est rarement tout à fait vrai.

**Limites.** Regrouper par valeur exacte rend la décomposition exacte, mais avec peu
d'observations et beaucoup de valeurs distinctes la fiabilité paraît plus mauvaise
qu'elle n'est (chaque classe a un effectif minuscule). Un bon score peut venir de
prévisions faciles : le score de Brier ne compare que des prévisions de difficulté
comparable. Enfin la calibration juge des probabilités, pas des décisions.

**Diagnostic.** Règles explicites (module `decision_lab.journal.diagnostic`), par
exemple : « bonne décision, mauvais résultat » si l'utilisateur reprendrait la même
décision avec les informations de l'époque, ne reconnaît ni faille de raisonnement ni
information négligée, et le résultat diffère de l'anticipation. Une règle ne se déclenche
jamais sur une réponse manquante. Une alerte signale un **biais rétrospectif** possible [@fischhoff-1975] :
décision reniée après un mauvais résultat sans qu'aucune faille, information négligée ou
élément connaissable ne soit identifié.

**Exercices de calibration.** Banque `journal/exercices.json` (46 questions, chacune avec
explication et source). Les valeurs de type « calcul » sont recalculées par
`tests/test_architecture_exercices.py` ; les autres renvoient à un document de référence
(SI 2019 [@bipm-si-2019], UAI [@uai-2012-b2; @uai-2006-b5-b6], textes officiels datés
[@constitution-1958; @loi-1905; @ddhc-1789]). Les séries sont stockées sous le genre
`exercice`, distinct du genre `journal` : `/api/journal/calibration` ne peut pas les lire.
Le serveur corrige lui-même à partir de la banque ; le client n'envoie que ses réponses
(schéma strict, 50 questions au plus, pas de doublon, confiance entre 0,5 et 1, bornes
finies et ordonnées). Bilan : Brier et courbe sur les paires (confiance, réponse juste),
excès de confiance = confiance moyenne − taux de réussite, et taux de couverture des
intervalles avec son intervalle de Wilson. Le verdict « trop étroits » ou « trop larges »
n'est rendu qu'à partir de 20 intervalles, et seulement si l'intervalle à 95 % exclut 80 %.
Limite assumée : la banque est petite ; les questions déjà vues passent en dernier et sont
signalées, car s'en souvenir fausse la mesure.

**Erreurs à éviter.** Réécrire ses prévisions après coup ; juger sa calibration sur
une poignée de décisions ; confondre un score de Brier faible obtenu sur des événements
quasi certains avec une bonne capacité de prévision.
:::
