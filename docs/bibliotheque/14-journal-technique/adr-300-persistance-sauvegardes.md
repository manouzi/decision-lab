---
titre: "ADR 300 — Persistance, sauvegardes, restauration, export"
resume: "Documents JSON versionnés dans SQLite ; aucune suppression sans copie préalable ; export lisible."
duree: 5
ordre: 300
auteur: "architecture"
---

**Statut :** accepté (2027-01-01). **Décideur :** architecture.

## Contexte
Données personnelles, locales, appelées à durer des années ; mandat : « aucune
suppression sans accord », « sauvegarde avant toute modification importante »,
« reprise fiable ».

## Décision
- SQLite en mode WAL, `synchronous=NORMAL` : une transaction validée survit à une coupure
  (au pire la toute dernière est perdue en cas de panne électrique, jamais la base).
- Chaque écriture archive la version précédente (`historique`) ; une écriture identique ne
  crée pas de révision ; un document supprimé puis recréé reprend la numérotation après son historique.
- Sauvegarde par l'API `backup` de SQLite (copie cohérente même serveur en marche), fichiers horodatés
  `donnees/sauvegardes/decision-lab-AAAAMMJJ-HHMMSS-mmm[-motif].sqlite`, droits 600. Sauvegarde
  automatique au démarrage au plus une fois par jour. **Aucune rotation automatique** : rien n'est supprimé.
- Restauration : contrôle d'intégrité de la source (`PRAGMA integrity_check`, tables attendues),
  confirmation explicite (« oui » ou `--oui`), sauvegarde `avant-restauration` de l'état courant,
  puis copie par l'API `backup` (possible serveur en marche : sa connexion voit la base restaurée).
- Export JSON lisible (`format: decision-lab-export`, `version: 1`) : documents et historique.
  Import par fusion, précédé d'une sauvegarde `avant-import` : absent → inséré tel quel ;
  identique → ignoré ; différent → conflit signalé, ou nouvelle révision avec `--remplacer`.
- Exemples fictifs : installés seulement s'ils sont marqués `fictif: true` ; empreinte conservée
  (`exemples_installes`) pour ne jamais écraser un exemple modifié ni réinstaller un exemple supprimé.

## Conséquences
Le répertoire des sauvegardes grossit lentement (une base de quelques centaines de Kio par jour
d'utilisation au plus) ; le nettoyage reste une décision de l'utilisateur.

## Alternatives écartées
Copie de fichier brute (incohérente pendant une écriture) ; rotation automatique (suppression
sans accord) ; export binaire (illisible sans l'application).
