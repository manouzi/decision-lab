---
titre: "Architecture de Decision Lab : vue d'ensemble"
resume: "Comment Decision Lab fonctionne sur votre machine, pourquoi il reste simple, et comment il protège vos données."
duree: 15
ordre: 10
auteur: "architecture"
---

::: directeur
**À quoi cela sert ?** Decision Lab est une application qui tourne entièrement
sur votre ordinateur. Rien n'est envoyé ailleurs, aucune inscription, aucun
abonnement, aucune IA obligatoire.

**Ce qu'il faut retenir, en quatre commandes :**

| Commande | Effet |
|---|---|
| `./dl start` | démarre Decision Lab ; l'adresse s'affiche (http://127.0.0.1:8420/) |
| `./dl stop` | l'arrête proprement |
| `./dl save` | crée un point de reprise de vos données |
| `./dl restore` | liste les points de reprise ; `./dl restore <nom>` en restaure un |

Vos données vivent dans le répertoire `donnees/`, lisible par vous seul.
Avant toute restauration ou importation, l'état actuel est **toujours**
sauvegardé d'abord : rien n'est jamais supprimé sans copie.
Un point de reprise est aussi créé automatiquement au démarrage, au plus une fois par jour.
`./dl export` produit un fichier JSON lisible de toutes vos données, à conserver
ailleurs ou à relire dans dix ans sans Decision Lab.
:::

::: apprenant
## Comment cela fonctionne

```
navigateur  ──►  http://127.0.0.1:8420  ──►  serveur Python (FastAPI)
  (interface :                                 ├─ calculs (NumPy, SciPy, NetworkX)
   Preact + D3,                                └─ stockage SQLite : donnees/decision-lab.sqlite
   sans construction)
```

- **Le serveur** (un programme Python) répond aux demandes de l'interface :
  enregistrer un dossier, lancer une simulation, calculer un score de calibration.
- **Le stockage** est une seule base SQLite. Chaque document (un dossier, une carte,
  une entrée de journal…) est un objet JSON. À chaque modification, l'ancienne
  version part dans un **historique** : on peut toujours retrouver ce qui avait été
  écrit au moment d'une décision — c'est essentiel pour le journal.
- **L'interface** est faite de modules indépendants (`web/modules/<nom>/`), chargés
  à la demande. Chaque module déclare son titre dans un petit fichier `manifest.json` ;
  le serveur les découvre tout seul.
- **Le dossier** est l'objet central : une question (« Comment répartir mon temps ? »)
  à laquelle se rattachent des lentilles — carte du système, décision, futurs,
  stratégie, critiques, journal. Une lentille pointe vers son dossier ; la page du
  dossier les rassemble, qu'elles y aient été liées depuis le dossier ou depuis le module.

### Démarrage, arrêt, reprise
`./dl start` vérifie que le port est libre, que le serveur n'est pas déjà lancé, puis
le démarre en arrière-plan et attend qu'il réponde. Si l'ordinateur s'est éteint
brutalement, le fichier qui retenait le numéro du processus est reconnu comme obsolète
(le processus n'existe plus, ou n'est plus Decision Lab) et nettoyé ; la base est
contrôlée au redémarrage. SQLite, en mode « journal d'écriture anticipée » (WAL),
garantit qu'une écriture validée survit à une coupure.

### Essayez
Lancez `./dl start`, ouvrez un dossier, puis `./dl save`, modifiez le dossier, et
`./dl restore` : la liste montre vos points de reprise, y compris celui que la
restauration créera avant d'agir.
:::

::: expert
## Choix et justifications

**Sans étape de construction (ADR 001).** Modules ES natifs, Preact + htm, D3 v7,
vendorisés. *Pourquoi :* un projet personnel qui doit durer plusieurs années ne doit pas
dépendre d'une chaîne npm (centaines de paquets, mises à jour cassantes, outil de
construction à maintenir). Un navigateur récent suffit ; les fichiers servis sont ceux
qu'on lit. *Limites assumées :* pas de typage statique (TypeScript), pas de
minification ni d'élimination de code mort, pas de rechargement à chaud des composants,
des gabarits `htm` vérifiés seulement à l'exécution. Ces limites sont compensées par
un test de bout en bout dans un vrai navigateur (`tests/test_architecture_e2e.py`).

**Documents JSON versionnés dans SQLite (ADR 300).** Un schéma par genre, validé par
le module propriétaire (pydantic), plutôt qu'un schéma relationnel global : chaque
module évolue seul. Requêtes transverses par `json_extract` (ex. toutes les lentilles
d'un dossier). Pas de Polars ni de DuckDB : aucun volume ne le justifie.

**Protection locale (ADR 301).** Écoute sur 127.0.0.1 uniquement (non configurable).
Une page web malveillante ouverte dans le même navigateur peut tout de même viser
`127.0.0.1` : le serveur refuse donc un en-tête `Host` étranger (parade au *DNS
rebinding*), toute écriture venant d'une autre origine ou non JSON (parade au CSRF),
n'émet aucun en-tête CORS, limite la taille des requêtes (8 Mio) et envoie une
politique de sécurité du contenu stricte (aucun script externe ; le seul script en
ligne, la carte d'import, est autorisé par son empreinte SHA-256 calculée au vol).
Répertoire de données en 700, fichiers en 600, `umask 077`.

**Calculs bornés (ADR 304).** Routes synchrones exécutées hors de la boucle
d'événements ; au plus `MAX_FILS_CALCUL` calculs lourds simultanés (`@calcul_lourd`),
tirages plafonnés par `MAX_TIRAGES` ; au-delà d'une attente de 30 s, réponse 503
explicite. Les durées récentes sont visibles dans `/api/systeme/performances`.

**Extensibilité.** Ajouter une API : un fichier `api/<nom>.py` exposant `routeur`.
Ajouter un module d'interface : un dossier `web/modules/<id>/` avec `manifest.json`.
Aucun fichier partagé à modifier. Ajouter des exemples : un JSON dans `exemples/`
marqué `"fictif": true` (identifiant stable déduit du chemin ; jamais d'écrasement
d'une donnée modifiée par l'utilisateur, grâce à une empreinte conservée à l'installation).

**Alternatives écartées.** Base par fichier JSON (pas de transaction, corruption
possible à la coupure) ; PostgreSQL (un service à administrer pour un seul utilisateur) ;
application de bureau empaquetée (chaîne de construction lourde, même limite de durabilité).

**Erreurs à éviter.** Ouvrir l'écoute sur `0.0.0.0` « pour tester depuis le téléphone » :
les données deviendraient accessibles au réseau local. Supprimer `donnees/` pour
« repartir de zéro » : préférez `./dl save` puis un répertoire neuf via
`DECISION_LAB_DONNEES=/autre/chemin ./dl start`.
:::
