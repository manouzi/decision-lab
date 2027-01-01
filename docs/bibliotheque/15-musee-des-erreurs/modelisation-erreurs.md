---
titre: "Musée des erreurs — modélisation"
resume: "Un modèle qui favorisait une stratégie, un serveur qui servait du code périmé, une simulation trop courte prise pour une réponse."
duree: 5
ordre: 20
auteur: "modélisation"
---

## 1. La stratégie perdante par construction

**Erreur.** Dans la première version du modèle d'allocation, la répartition uniforme perdait dans
toutes les cases du balayage. La réaffectation dynamique partageait son temps selon une règle fixe
(deux tiers, un tiers) choisie sans justification.
**Pourquoi c'est grave.** Un outil qui fait toujours gagner la même stratégie n'informe pas : il
répète les choix de son auteur.
**Correction.** Ajout de la valeur des livraisons partielles, d'une lassitude qui pénalise la
concentration prolongée, d'une règle dynamique à seuil de changement. Pour chaque stratégie, un
cas limite où elle gagne strictement, vérifié par un test.
**Leçon.** Chercher, avant de conclure, la situation où la stratégie perdante gagnerait. Si on ne
la trouve pas, suspecter le modèle.

## 2. La réponse d'une simulation trop courte

**Erreur.** L'expérience des files d'attente donnait 7,7 comme réponse à « par combien l'attente
est-elle multipliée entre 50 et 90 % d'occupation ? ». Cette valeur venait de 12 000 demandes
simulées. La valeur exacte est 9.
**Pourquoi.** Près de la saturation, les longues périodes d'attente sont rares et énormes : une
simulation courte les sous-représente, et sa moyenne est biaisée vers le bas.
**Correction.** La réponse vient de la formule exacte (Pollaczek-Khintchine) ; la simulation est
affichée à côté, allongée près de la saturation, avec un avertissement.
**Leçon.** Quand une formule existe, l'utiliser pour vérifier la simulation, pas l'inverse.

## 3. Un arrondi à la semaine qui pénalisait la concentration

**Erreur.** Dans l'expérience 2, le temps restant dans une semaine après une livraison était
perdu jusqu'à la semaine suivante. Mener les projets un par un multiplie les livraisons en cours
de semaine : cette stratégie perdait environ une semaine et demie qu'elle n'aurait pas dû perdre.
Sans coût de changement, « tout de front » finissait donc plus tôt, ce qui est impossible.
**Détection.** En relisant la page de documentation : la dernière livraison aurait dû être la
même dans les deux cas.
**Correction.** Simulation en temps continu, d'une livraison à la suivante ; un test vérifie
désormais cette conservation du travail.
**Leçon.** Chercher l'invariant (ici : le travail total) et le tester. Un pas de temps grossier
peut favoriser une stratégie en silence.

## 4. Un serveur d'essai qui servait l'ancien code

**Erreur.** Après modification d'un routeur, la page du Future Simulator restait vide. Le serveur
d'essai tournait toujours avec l'ancien code, et `./dl stop` ne l'arrêtait pas.
**Pourquoi.** `./dl` retrouve son processus à partir des variables d'environnement (port, dossier
de données) ; lancé sans les mêmes variables, il cherchait un autre serveur.
**Leçon.** Arrêter et relancer avec exactement le même environnement, puis vérifier la réponse
d'une route nouvelle avant de conclure qu'un écran est cassé.

## 5. Un tableau de comparaison décalé

**Erreur.** Dans le Playground, une situation sans formule théorique avait un chiffre de moins :
ses valeurs glissaient d'une colonne, et l'attente simulée s'affichait sous « attente théorique ».
**Correction.** Colonnes alignées par libellé, tiret quand la valeur manque.
**Leçon.** Associer une valeur à son libellé, jamais à sa position.
