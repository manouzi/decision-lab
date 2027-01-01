---
titre: "Ce que l'analyse d'une carte causale peut (et ne peut pas) révéler"
resume: "Boucles, dépendances critiques, goulots, effets indirects, leviers : comment le System Mapper les calcule, et pourquoi chacun reste une piste à vérifier."
duree: 15
ordre: 20
auteur: "modélisation"
---

::: directeur
**Ce que c'est.** Une carte relie des variables par des flèches (« plus de fatigue, moins de
productivité »). L'analyse parcourt ce graphe et signale les structures qui comptent souvent :
boucles qui s'emballent ou se stabilisent, nœuds par lesquels tout passe, effets indirects.
**Pourquoi ça compte.** Les conséquences indirectes sont celles qu'on oublie ; une boucle
inaperçue explique souvent pourquoi « plus d'effort » donne moins de résultat.
**Ce qu'on en retient.** L'analyse propose des pistes. Elle ne sait que ce que la carte dit, et
une flèche oubliée change tout.
:::

## Les cinq analyses

**Boucles de rétroaction.** Une boucle dont le nombre de liens négatifs est pair se renforce (R) :
elle amplifie un écart. Impair : elle équilibre (B) et ramène vers une cible [@sterman-2000]. Si un
lien a un signe inconnu, la boucle est « indéterminée ». L'analyse additionne aussi les délais
des liens : une boucle d'équilibre lente peut osciller.

**Dépendances critiques.** Un nœud est critique pour un objectif si, une fois retiré, aucun
chemin ne relie plus certaines causes à cet objectif.

**Goulots.** Les nœuds par lesquels passent beaucoup de plus courts chemins (centralité
d'intermédiarité). C'est une mesure de position, pas de débit : elle rappelle la théorie des
contraintes [@goldratt-cox-1984] sans la remplacer.

**Effets indirects.** Chemins de 2 à 4 liens. Leur signe est le produit des signes : il devient
« ambigu » quand deux chemins entre les mêmes nœuds ont des signes opposés.

**Leviers candidats.** Un score combine la présence dans des boucles, la centralité et la portée
(nombre de nœuds atteints). Meadows classe les leviers d'un système, des paramètres (faibles) aux
règles et aux buts (forts) [@meadows-1999] : un score topologique ne voit que la structure, jamais
cette hiérarchie.

::: attention
Chaque résultat est livré avec ses limites, et avec le statut de preuve le plus faible des liens
qu'il emprunte. Une boucle dont un lien est une « intuition » n'est qu'une hypothèse de boucle.
:::

:::: expert
::: theorie
Implémentation : NetworkX. Cycles simples de longueur au plus 8 (au plus 200), délais convertis en
semaines, centralité d'intermédiarité normalisée, chemins simples bornés à 4 liens et 8 effets par
source. Cartes limitées à 300 nœuds et 1 500 liens ; sur la carte d'Inès (16 nœuds, 25 liens),
l'analyse prend une dizaine de millisecondes. Tests : `tests/test_modelisation_carte.py` (boucles
R, B et indéterminées, centralité 0,5 pour le nœud central d'un chemin orienté à trois nœuds, polarité ambiguë).
:::
::::

## Limites

- Les flèches d'une carte sont des hypothèses causales : l'analyse ne les valide pas.
- Une relation non linéaire (un effet qui change de signe au-delà d'un seuil) n'a pas de signe
  unique ; la carte la simplifie.
- L'intensité des liens n'est pas prise en compte dans les boucles : une boucle faible compte
  autant qu'une boucle forte.
