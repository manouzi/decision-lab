---
titre: "ADR 401 — Interface du System Mapper : symbologie, zoom sémantique, interactions"
resume: "Comment la carte de système distingue types, statuts, polarités et délais, et pourquoi elle zoome par niveaux de sens."
duree: 5
ordre: 401
auteur: "direction artistique"
---


**Statut** : accepté (2027-01-01). **Fichiers** : `web/modules/carte/` (vue-carte.js, module.js, carte.css).

## Contexte

Le mandat (§4) demande de créer, déplacer, relier et qualifier des composants ; de distinguer
faits, observations, hypothèses, intuitions, relations démontrées et incertaines ; de passer
d'une vision globale à chaque composant ; d'identifier boucles, goulots, leviers, en
expliquant les limites ; et de rappeler qu'un lien dessiné n'est pas une preuve de causalité.

## Décisions

1. **Une symbologie d'atlas, pas des pastilles colorées.** Chaque type de nœud a sa forme :
   composant (rectangle), acteur (pilule), ressource (hexagone), variable (rectangle arrondi
   sur papier), objectif (double cadre), contrainte (bande hachurée), événement (coins coupés),
   stock (boîte épaisse, convention des diagrammes de stocks et flux), flux (pilule claire).
2. **Le statut épistémique se lit sans couleur** : glyphe à gauche du libellé (■ ● ◇ ○) et
   bordure (pleine, fine, tiretée, pointillée). Liens : **trait plein** pour une relation
   démontrée, **tireté** pour une relation incertaine ; l'épaisseur traduit l'intensité
   déclarée. Dépendance : pointillé fin ; flux : double trait (tuyau) ; influence : pointe ouverte.
3. **Notation des diagrammes causaux** : polarité `+` / `−` / `?` près de la flèche (le `?`
   reste visible : une polarité inconnue est une information) ; délai noté par deux traits
   parallèles au milieu du lien ; boucles identifiées par une flèche circulaire orientée dans
   le sens de circulation et une lettre R (amplificatrice) ou B (stabilisatrice).
4. **Zoom sémantique à trois niveaux** : vue globale (< 60 %) — régions (groupes) et nœuds
   importants seulement, étiquettes à taille d'écran constante ; composants (60–145 %) —
   libellés (jamais sous 11 px à l'écran : un halo les garde lisibles s'ils débordent un peu du cadre), polarités, délais ; détail (> 145 %) — type, groupe, description, valeur,
   délai chiffré. Un double-clic « explore » un composant : ses voisins restent nets, le reste
   s'estompe, un fil d'Ariane ramène à la vue globale.
5. **Le rappel de causalité est permanent** dans le cartouche de légende (repliable, mais la
   phrase reste affichée), dans le panneau d'un lien, dans la liste des cartes.
6. **L'analyse vient de la modélisation** (`POST /api/carte/analyse`) et s'affiche avec ses
   limites *par mécanisme* (repliables), le lien le plus fragile de chaque boucle et le maillon
   faible global. Seuls les trois premiers leviers et goulots sont marqués sur la carte (L, G),
   pour ne pas la transformer en tableau de bord.
7. **Sauvegarde automatique** (1,2 s après la dernière modification) dans l'entrepôt versionné ;
   l'historique conserve chaque révision. Import/export JSON au format CONTRATS §4.
8. **`monterCarte` est autonome** : le composant injecte sa feuille de style, impose une
   hauteur minimale et se recadre tant que l'utilisateur n'a pas touché la vue, pour pouvoir
   être monté par n'importe quel module (parcours intégré).

## Erreurs rencontrées (musée des erreurs)

- Le champ « Libellé » reçoit le focus à la création d'un nœud (utile pour nommer tout de suite),
  mais captait alors les raccourcis clavier (« l » tapé dans le libellé au lieu de changer
  d'outil). Correctif : focus seulement pour un nœud neuf, sortie par Entrée ou Échap.
- La carte du parcours s'affichait sans style (nœud noir) et coupée à 150 px : un SVG en
  `height: 100%` dans un parent sans hauteur retombe à la taille par défaut. Correctif :
  style injecté par le composant, SVG positionné en absolu, hauteur minimale.
- Cadrage initial trop petit à 1024 px : la carte s'ouvrait en « vue globale », étiquettes
  masquées. Correctif : échelle minimale de 62 % au premier affichage en édition.

## Limites connues

- Pas de disposition automatique des nœuds (placement manuel) ; pas d'annulation multi-niveaux
  (l'historique des révisions en tient lieu).
- Aux échelles inférieures à 70 %, les libellés des nœuds deviennent petits ; zoomer ou
  explorer un composant.
