---
titre: "Sept expériences pour éprouver son intuition des systèmes"
resume: "Apprentissage et oubli, dispersion, croissance exponentielle, files d'attente, propagation, seuils, robustesse : prédire, simuler, comprendre l'écart."
duree: 60
ordre: 10
auteur: "modélisation"
---

::: experience app:/experiences Ouvrir le Simulation Playground
:::

::: directeur
**Ce que c'est.** Sept petites simulations, chacune construite autour d'une intuition fréquente
et souvent fausse. On note sa prédiction **avant** de voir le résultat ; la réponse reste masquée
jusque-là.
**Pourquoi ça compte.** Ces mécanismes (saturation, seuils, croissance, propagation) se
retrouvent dans l'organisation d'une équipe, d'un agenda ou d'une chaîne d'approvisionnement.
**Ce qu'on en retient.** L'écart entre sa prédiction et le résultat est la partie utile de
l'exercice.
:::

Chaque expérience présente le problème, la prédiction, les paramètres, une vraie simulation, les
résultats, plusieurs situations comparées, les mécanismes, les limites et une application. Les
chiffres ci-dessous sont obtenus avec la graine 2027 et les réglages par défaut.

## 1. Apprentissage, oubli et répétition

Trois façons de répartir le même temps d'étude avant un test : tout enchaîner, intervalles
réguliers, intervalles croissants. Au test, les trois se valent (92, 88 et 91 % de rétention). Un
mois plus tard, tout enchaîner ne laisse que 12 %, contre 60 et 66 % avec des intervalles.

::: hypothese
Le modèle d'oubli est volontairement simple : rétention $R(t) = e^{-t/S}$, et chaque révision
multiplie la stabilité $S$ par $1 + g \times$ (part déjà oubliée). C'est une forme plausible, non
une loi mesurée sur une personne. Les pourcentages
illustrent un mécanisme ; ils ne prédisent pas votre mémoire.
:::

## 2. Accumulation des projets et dispersion de l'attention

Cinq projets d'environ 40 heures (efforts réels incertains), 10 heures par semaine. Un projet à
la fois : première livraison en 4 semaines, dernière vers 21. Tout de front : première livraison
en 21 semaines, dernière vers 29. Même sans aucun coût de changement, tout mener de front repousse
la première livraison à 14 semaines, et la dernière arrive exactement au même moment : le travail
total n'a pas changé, seules les livraisons intermédiaires ont reculé.

## 3. Croissance exponentielle et intuition humaine

Un phénomène qui double chaque jour couvre tout au jour 30. Il n'en couvrait que la moitié au jour
29, et 1 % vers le jour 23. La « règle de 70 » (temps de doublement ≈ 70 / taux en %) est
comparée au calcul exact, $\ln 2 / \ln(1+r)$.

## 4. Files d'attente et saturation

Un guichet, des demandes aléatoires. Passer de 50 à 90 % d'occupation multiplie l'attente moyenne
par 9, pas par 1,8. La simulation à événements discrets est comparée aux formules exactes :
attente de 40 minutes à 80 % d'occupation (simulée : 39,6), 190 minutes à 95 % (simulée : 184).
Des services de durée constante divisent l'attente par deux.

::: formule
Un guichet, services exponentiels (file M/M/1) : $W_q = \dfrac{\rho}{1-\rho}\,S$.
Services de durée constante (M/D/1) : $W_q = \dfrac{\rho}{2(1-\rho)}\,S$.
Plusieurs guichets : formule d'Erlang C.
:::

::: attention
Très près de la saturation, la moyenne simulée converge lentement : deux graines différentes
donnent des moyennes sensiblement différentes. L'interface le signale au-delà de 93 %.
:::

## 5. Propagation d'une perturbation dans un réseau

300 éléments, 4 voisins en moyenne ; chaque voisin d'un élément en panne tombe à son tour avec une
probabilité $p$. À 15 %, la panne touche moins de 1 % du réseau en moyenne ; à 25 %, environ 4 % ;
à 35 %, 25 %. Près du seuil, la distribution est bimodale : la plupart des incidents restent
minuscules, quelques-uns touchent la moitié du réseau. La moyenne décrit alors mal ce qui arrive.
Un réseau à centres très connectés a un seuil plus bas.

## 6. Effets de seuil

Cent personnes adoptent une pratique dès qu'une part suffisante des autres l'a adoptée : c'est le
modèle de seuils de Granovetter [@granovetter-1978]. Seuil moyen de 25 %, 5 % de pionniers : avec
une dispersion des seuils de 10 points, l'adoption finale moyenne est de 45 % ; à 12 points, 89 %.
La moyenne des préférences n'a pas changé ; le comportement du groupe, si.

## 7. Robustesse face à l'incertitude

Fixer une production avant de connaître la demande (Atelier Ferrand, fictif). La quantité qui
maximise le profit moyen dépend du rapport entre marge et coût. Quand l'incertitude grandit, elle
devient fragile : dans les 10 % de pires années, une quantité prudente perd moins. Si la
prévision elle-même est biaisée, l'optimum calculé ne l'est plus.

::: formule
Demande normale $D \sim \mathcal N(\mu, \sigma)$, quantité $Q$, $z = (Q-\mu)/\sigma$ :
$\mathbb E[\min(D,Q)] = \mu - \sigma\,[\varphi(z) - z(1-\Phi(z))]$.
Quantité optimale en moyenne : quantile $(p-c)/p$ de la demande.
:::

:::: expert
::: theorie
Chaque expérience est vérifiée contre une référence indépendante dans
`tests/test_modelisation_experiences.py` : M/M/1 ($W_q = 1$ à $\rho = 0{,}5$), M/M/2 (formule
d'Erlang C, 1/3), M/D/1 (0,5) ; temps de doublement exact ; espérance analytique du profit
(écart inférieur à 0,5 % sur 400 000 tirages) ; cascades triviales ($p=0$, $p=1$) ; seuils
réguliers, où une cascade complète s'arrête dès qu'on retire un maillon ; livraisons séquentielles
calculées à la main (4, 8, 12, 16 semaines).
:::
::::

Les expériences 4, 8 et 9 du programme (optimisation collective, coopération, coût de
l'information) sont construites par le rôle « décision » dans le Studio ; elles figurent dans la
même liste.

## Limites communes

- Chaque modèle isole un mécanisme ; la réalité en combine plusieurs.
- Les paramètres par défaut sont choisis pour rendre le mécanisme visible, pas pour représenter
  une situation réelle.
- Une expérience qui surprend montre que l'intuition peut se tromper ; elle ne prouve pas que le
  modèle est juste.
