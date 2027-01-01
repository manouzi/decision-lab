---
titre: "Musée des erreurs : la règle CSS coupée en deux"
resume: "Supprimer des lignes de CSS par motif a laissé des déclarations orphelines qui ont désactivé les règles suivantes."
duree: 5
ordre: 300
auteur: "architecture"
---

**Ce qui s'est passé.** En alignant les modules Dossiers et Journal sur le design system,
des règles CSS ont été supprimées ligne à ligne par un motif (« toute ligne qui commence par
`.dl-page` »). Une règle écrite sur deux lignes a perdu son sélecteur mais gardé sa seconde
ligne : `  width: 100%; … }`. Le navigateur a alors ignoré cette ligne **et la règle suivante**
(ici le style des boutons-liens), qui sont apparus encadrés comme des boutons.

**Comment on l'a vu.** Sur une capture d'écran, pas dans les tests : aucun test ne vérifie
l'apparence d'un bouton.

**Leçon.** Éditer du CSS par blocs (sélecteur jusqu'à l'accolade fermante), jamais par lignes ;
après une modification de feuille de style, regarder réellement une capture. Même leçon
pour un collage : le préfixe `dl-` était partagé avec le design system, ce qui a fait entrer
en collision `.dl-entete` et `.dl-note` ; les classes propres aux modules d'architecture sont
désormais préfixées `ar-` quand elles n'ont pas d'équivalent dans le design system.

**Récidive instructive.** Plus tard, pour retirer des règles devenues inutiles, un script a
supprimé les blocs dont le sélecteur *contenait* un nom donné : `dossiers-reeval` a emporté
`dossiers-reevals`, et l'expression régulière, incapable de suivre les accolades imbriquées,
a cassé la règle `@media` voisine. Là encore, c'est une capture qui l'a révélé. Correction :
repartir de la version enregistrée dans Git et retirer les règles mortes une par une, par
numéro de ligne vérifié, puis compter les accolades ouvrantes et fermantes.
