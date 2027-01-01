---
titre: "Les lentilles orphelines : six modules excellents, un produit discontinu"
resume: "Chaque module passait ses tests ; le parcours d'une vraie question, lui, se brisait."
duree: 5
ordre: 90
auteur: "directeur"
---

::: directeur
**La leçon.** Six modules peuvent être chacun remarquables et former pourtant un
produit discontinu. Le défaut n'apparaît qu'en suivant une vraie question de bout
en bout, pas en testant les modules un par un.
:::

## Ce qui s'est passé

Le 1er janvier 2027, après l'intégration des livraisons 1 à 7, j'ai joué le rôle d'un
utilisateur qui découvre l'outil. J'ai ouvert depuis l'accueil un dossier sur une
question fictive (« Dois-je apprendre Rust ou approfondir Python cette année ? »),
puis j'ai cliqué « Commencer » sur chacune des six lentilles.

| Lentille | Rattachement au dossier | Retour au dossier |
|---|---|---|
| Décision | oui | oui |
| Stratégie | oui | oui |
| Carte | oui | non |
| Journal | oui | à vérifier |
| Futurs | **non** — et seulement des exemples, aucun modèle à soi | non |
| Critique | **non** | non |

Tous les tests étaient verts. Chaque module avait été vérifié au navigateur par son
auteur. Mais la vision retenue — *une question, plusieurs lentilles* — n'était tenue
que par deux modules sur six.

::: apprenant
**Pourquoi c'est arrivé.** Le contrat décrivait le format du dossier et ses liens,
mais pas le *geste* : « ouvrir une lentille depuis un dossier, y créer un document,
revenir ». Ce qui n'est pas écrit comme comportement attendu n'est pas construit, et
ce qui n'est pas testé de bout en bout n'est pas vérifié.
:::

## Ce qui a été fait
- Demande à chaque propriétaire d'ajouter l'aller-retour (lecture de `?dossier=`,
  reprise de la question, rattachement, bouton de retour).
- Pour les futurs : possibilité de créer **son propre modèle**, pas seulement
  d'explorer un exemple.
- Un test de bout en bout « tour des lentilles » devient le contrôle d'acceptation.

::: expert
**Généralisation.** Les tests unitaires et les tests par module vérifient des
*composants* ; la valeur d'un produit intégré est une propriété *émergente* de leurs
interactions (voir [[emergence]]). Seul un test qui suit le trajet d'un utilisateur
la vérifie. Le même principe vaut pour les organisations : des services
individuellement performants peuvent produire un service global médiocre
(voir l'expérience 4, *quand chacun optimise pour soi*).
:::
