---
titre: "Critique du produit n° 1 : un nouveau venu face au laboratoire"
resume: "Premier essai complet de Decision Lab après l'intégration du design system, du Studio et du Strategy Lab : ce qui aide, ce qui trompe, ce qui ralentit."
duree: 15
ordre: 100
auteur: "pédagogie"
---

**Protocole.** Le 1er janvier 2027, après fusion de `main` (design system, Decision Studio,
Strategy Lab, parcours « Le temps d'Inès »), l'application a été lancée avec une base vide
et parcourue comme le ferait une personne qui la découvre : accueil, parcours de cinq
minutes, Decision Studio sur l'exemple fictif, examen d'une affirmation rattachée à un
dossier. Les constats sont classés selon le mandat (§17). Ce sont des **interprétations**
d'un seul essai, pas une étude d'usage.

::: interpretation Ce qui aide vraiment
- La simulation compare les stratégies sur **les mêmes 2 000 futurs** et l'écrit.
- Le parcours explique que « le futur moyen n'est pas la moyenne des futurs », chiffres à
  l'appui : c'est l'idée la plus instructive de l'essai.
- L'étape « cinq situations, cinq gagnantes » montre que le modèle ne favorise aucune
  stratégie par construction. C'est un dispositif d'honnêteté rare, à généraliser.
- Les options restent **dans l'ordre de saisie**. Aucune couleur ne signale une
  « gagnante », et les critères qualitatifs ne sont jamais convertis en nombres.
:::

## Constats

**1. Fausse précision.** Le parcours affiche « 130 [85,4 ; 179] », « compétences 48,1 »,
« regret 1,29 ». Le Studio affiche des intervalles comme « [43,8 ; 56,82] », avec un nombre
de décimales variable. Ces valeurs viennent d'un modèle jouet aux paramètres inventés :
trois ou quatre chiffres significatifs suggèrent une mesure. *Proposition :* deux chiffres
significatifs pour les résultats simulés (« 130 [85 ; 180] »), et le même format partout.
→ modélisation, décision.

**2. Une hypothèse fragile décide du classement, sans être signalée.** Avec les hypothèses
par défaut, la « répartition uniforme » livre 0 projet sur 3 et finit dernière. Ce résultat
dépend surtout d'une hypothèse : un projet inachevé ne vaut que 25 % de sa valeur, au
prorata. L'étape 6 permet de le découvrir, mais le tableau de l'étape 5 ne dit pas quelle
hypothèse pèse le plus. *Proposition :* une ligne « ce classement dépend surtout de… »,
calculée par une sensibilité simple (l'hypothèse dont une variation de ± 50 % change le plus
le rang). → modélisation.

**3. La colonne « Meilleure dans x % des futurs » invite à désigner une gagnante.** Elle est
juste, mais c'est la seule colonne qui se lit comme un verdict. Elle attire l'œil avant
l'énergie ou le regret. *Proposition :* la placer après le regret, avec l'infobulle « sous
ces hypothèses ». → modélisation.

**4. Temps avant la première expérience intéressante.** Sur le parcours dit « de cinq
minutes », il faut lire trois étapes, faire deux prédictions et une estimation, parcourir
14 curseurs d'hypothèses, puis attendre environ 6 secondes de calcul. Pour un nouveau venu,
c'est plutôt quatre à six minutes avant le premier résultat. Une fiche de modèle mental
(par exemple la régression vers la moyenne) donne une expérience manipulable en deux clics
et vingt secondes. *Propositions :* replier les hypothèses dans un « Toutes les hypothèses »
(trois visibles) ; signaler que le calcul est en cours ; mettre sur l'accueil une entrée
« une expérience en une minute ». → modélisation, direction artistique.

**5. « Les expériences arrivent »** s'affiche sur l'accueil alors que trente expériences
manipulables existent dans les modèles mentaux, et trois dans le Studio. Le nouveau venu
conclut à tort que le laboratoire est encore vide. → direction artistique (accueil).

**6. Hypothèse mal comprise (risque).** « Valeur créée (points) » n'est définie nulle part à
l'écran où elle s'affiche. Un lecteur pressé la prendra pour une mesure de réussite réelle.
*Proposition :* une phrase sous le tableau (« points : somme pondérée des compétences et
des projets, selon les poids de l'étape 3 »). → modélisation.

## Ce que la même critique a trouvé chez nous (pédagogie)

- **L'atelier Esprit critique n'était pas relié aux dossiers.** Le contrat prévoit
  `#/critique/<id>` et la création depuis un dossier (`?dossier=`). Le module n'offrait ni
  l'un ni l'autre, et un examen serait apparu dans un dossier sous le titre
  « critique <id> ». *Corrigé et testé.*
- **Dès le premier ajout, six ou sept « lacunes » s'affichaient** sous un titre qui sonnait
  comme un verdict. *Corrigé :* deux listes, « Dans la formulation » et « Encore à
  examiner », avec la mention que la seconde raccourcit à mesure qu'on avance.
- **Reste à faire :** la prédiction obligatoire avant chaque expérience de modèle mental
  ajoute un clic, et beaucoup passeront outre (« Passer »). C'est voulu, mais non mesuré.

::: attention Limite de cette critique
Un seul parcours, fait par un membre de l'équipe qui connaît le vocabulaire. Les vrais
nouveaux venus trouveraient d'autres difficultés. Il faudrait au minimum un essai chronométré
par une personne extérieure au projet.
:::
