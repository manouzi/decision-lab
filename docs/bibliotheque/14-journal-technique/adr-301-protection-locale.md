---
titre: "ADR 301 — Protection du serveur local"
resume: "127.0.0.1 ne suffit pas : contrôle de l'hôte, de l'origine, de la taille, CSP stricte et droits privés."
duree: 5
ordre: 301
auteur: "architecture"
---

**Statut :** accepté (2027-01-01). **Décideur :** architecture.

## Contexte
Écouter sur 127.0.0.1 protège du réseau, pas du navigateur : une page web quelconque peut
envoyer des requêtes vers `http://127.0.0.1:8420`, ou, par *DNS rebinding*, faire passer un
nom de domaine pour l'adresse locale et lire les réponses.

## Décision (middleware `decision_lab.securite.ProtectionLocale`)
1. En-tête `Host` limité à `127.0.0.1`, `localhost` (et `testserver` pour les tests) → sinon 400.
2. Méthodes qui écrivent : refus (403) si `Origin` étranger ou `null`, ou `Sec-Fetch-Site`
   `cross-site`/`same-site` ; corps exigé en `application/json` sur `/api/` (415) — un formulaire
   HTML ordinaire ne peut pas en produire sans requête préalable que le navigateur bloque.
3. Aucun en-tête CORS : les autres origines ne lisent rien.
4. Taille maximale : 8 Mio (`DECISION_LAB_MAX_REQUETE`), vérifiée sur `Content-Length` et en flux (413).
5. En-têtes : CSP `default-src 'self'`, scripts `'self'` + empreinte SHA-256 des scripts en ligne de
   `web/index.html` (recalculée quand le fichier change), `frame-ancestors 'none'`, `nosniff`,
   `Referrer-Policy: no-referrer`, `Cache-Control: no-store` sur l'API, pas d'en-tête `Server`.
6. Hôte d'écoute non configurable ; `umask 077` ; répertoire de données 700, fichiers 600 ;
   identifiants de documents contrôlés (`^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`) ; aucune route n'écrit
   de fichier hors de `donnees/`.

## Conséquences
Un module qui ajouterait un script en ligne hors de `index.html` serait bloqué par la CSP :
c'est voulu (code dans des fichiers `.js`). La bibliothèque HTML générée (`/bibliotheque/`)
tolère les scripts en ligne, produits localement par le projet.

## Vérification
`tests/test_architecture_socle.py` : hôte étranger, origine étrangère, `text/plain`, absence de CORS,
CSP, taille, traversée de chemin, droits des fichiers.
