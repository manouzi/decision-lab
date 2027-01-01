---
titre: "Musée des erreurs : les blocs qui se ferment trop tôt"
resume: "Un bloc « ::: » imbriqué dans un autre du même nombre de deux-points ferme le bloc parent : le texte sort de son niveau sans aucun message."
duree: 5
ordre: 310
auteur: "pédagogie"
---

**Ce qui s'est passé.** Dans les pages de la bibliothèque, un niveau de lecture
(`::: apprenant`) contient souvent un exercice (`::: exercice`). Écrits tous deux avec trois
deux-points, le premier `:::` fermant (celui de l'exercice) fermait en réalité… le niveau.
La suite de la page sortait du niveau « Apprenant », et un `:::` orphelin restait affiché
dans le texte. L'erreur s'est reproduite trois fois, sur trois pages différentes, écrites par
la même personne qui avait rédigé le guide des auteurs.

**Comment on l'a vu.** La première fois, sur une capture d'écran. Les fois suivantes, grâce
au vérificateur : après le rendu, il cherche tout `:::` resté dans le texte (hors code) et
refuse la construction.

**Ce qu'on a changé.** La règle « bloc parent : au moins un deux-points de plus que ses
enfants » est dans le guide, et le contrôle est automatique (`decision-lab-docs --verifier`,
lancé par `check.sh`).

::: interpretation
La leçon générale : une règle que l'on connaît ne protège pas d'une erreur mécanique répétée.
Un contrôle automatique, si. C'est exactement ce que dit le chapitre sur les biais :
préférer les dispositifs aux exhortations.
:::
