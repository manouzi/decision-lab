# Decision Lab

Un laboratoire personnel pour mieux réfléchir : cartographier un système, structurer une décision, simuler des futurs, tenir un journal et mesurer la calibration de ses prévisions.

**À lire en ligne : https://manouzi.dev/decision-lab/**

## Démarrer

Il faut Linux ou macOS, Python 3.12 ou plus et [uv](https://docs.astral.sh/uv/).

| Commande | Effet |
|---|---|
| `./dl start` | démarre, puis ouvrir http://127.0.0.1:8420/ |
| `./dl stop` | arrête |
| `./dl save` | sauvegarde la base |
| `DECISION_LAB_SANS_E2E=1 ./check.sh` | lance les tests, sans les parcours dans le navigateur |

L'application écoute seulement sur votre machine, sans compte ni service extérieur. Vos données restent dans `donnees/`, jamais versionné.

## Comment c'est fait

J'ai écrit le cahier des charges et dirigé le travail. Une équipe d'agents Claude a conçu, codé, testé et rédigé l'essentiel, en une nuit de janvier 2027.

Ce dépôt contient le code sans son historique ni ses documents de travail. Quelques commentaires citent encore des documents internes (`CONTRACTS.md`, `CONTRATS.md`, mandat) qui n'y figurent pas.

Les données, entreprises et personnes sont fictives.

© Hamza Manouzi. Aucune licence de réutilisation n'est accordée pour l'instant. Les polices et bibliothèques tierces gardent leur propre licence.
