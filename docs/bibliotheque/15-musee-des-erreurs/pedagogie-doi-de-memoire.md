---
titre: "Musée des erreurs : le DOI connu de mémoire"
resume: "Deux DOI écrits de mémoire renvoyaient à d'autres articles. Le vérificateur hors ligne ne pouvait pas le voir."
duree: 5
ordre: 330
auteur: "pédagogie"
---

**Ce qui s'est passé.** La première version de `references.yaml` comptait environ 90 DOI,
tous écrits de mémoire. Le directeur les a confrontés à Crossref : 87 correspondaient au bon
titre, deux étaient **faux**. Celui de `bartlett-1978` renvoyait à un article sur l'hélium
liquide, celui de `wagenaar-sagaria-1975` à un article de 1982 sur les jeux à n personnes.
Les deux références existaient bien, mais leurs identifiants désignaient d'autres textes.

**Pourquoi personne ne l'avait vu.** `decision-lab-docs --verifier` tourne hors ligne : il
vérifie qu'une clé existe et qu'une référence a un moyen de vérification, pas que ce moyen
désigne le bon texte. Un DOI bien formé mais faux passe tous les contrôles.

**Ce qu'on a changé.**

- Les deux DOI ont été corrigés après vérification sur Crossref.
- Un contrôle en ligne, manuel, compare le titre et l'année de chaque DOI avec Crossref :
  `uv run python -m decision_lab.bibliotheque.verifier_doi [clés…]`. Il ne tourne ni dans
  les tests ni dans `--verifier`, qui restent hors ligne. Au premier passage, il a confirmé
  tous les DOI. Ses trois fausses alertes venaient de titres que Crossref tronque ou
  allonge : la comparaison tient désormais compte du titre principal, avant les deux-points.
- Les références ajoutées ensuite ont été vérifiées **avant** d'être inscrites.

::: interpretation
La leçon dépasse les DOI : une source citée de mémoire a l'air aussi solide qu'une source
vérifiée. Seul un contrôle extérieur les distingue.
:::
