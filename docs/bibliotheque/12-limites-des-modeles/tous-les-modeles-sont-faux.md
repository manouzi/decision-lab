---
titre: "Tous les modèles sont faux : comment s'en servir quand même"
resume: "Un modèle simplifie toujours. La question n'est pas s'il est vrai, mais pour quelle question il est utile, et ce qu'il cache."
duree: 15
ordre: 10
auteur: "pédagogie"
---

Chaque expérience de ce laboratoire est un **modèle jouet** : quelques équations, des
paramètres choisis, un tirage aléatoire identifié par une graine. Aucun ne décrit le monde.
Cette page explique pourquoi ce n'est pas un défaut caché, mais une propriété de tout
modèle — et comment en tirer parti sans se laisser tromper.

::: directeur
Un modèle est une simplification volontaire. Il est utile s'il aide à répondre à **une
question précise** mieux qu'on ne le ferait sans lui. Il devient dangereux quand on oublie
ses hypothèses, quand on prend ses chiffres pour des mesures, ou quand on l'utilise hors du
domaine pour lequel il a été construit.

**Pourquoi c'est important.** Les résultats d'un modèle arrivent souvent avec une précision
apparente (« 63,4 % ») qui n'a rien à voir avec la confiance qu'ils méritent.

**Quand l'utiliser.** Chaque fois qu'un chiffre sort d'un calcul, d'un tableur ou d'une
simulation : demandez ses hypothèses, son domaine de validité, et ce qui se passe si l'on
change les entrées.
:::

## Une simplification assumée

::: theorie Box, 1976
Le statisticien George Box écrivait que, tous les modèles étant faux, on ne peut pas
obtenir un modèle « correct » à force de le compliquer ; il faut plutôt chercher une
description simple qui fasse ressortir l'essentiel, et se demander quelles erreurs sont
importantes [@box-1976].
:::

Un plan de métro est faux : les distances, les courbes, l'échelle sont déformées. Il est
pourtant excellent pour la question « quelles lignes prendre ? » et inutilisable pour la
question « combien de temps à pied ? ». La qualité d'un modèle dépend de la **question**.

::: fait Vérifier un modèle est impossible, le mettre à l'épreuve ne l'est pas
Oreskes, Shrader-Frechette et Belitz ont montré qu'on ne peut pas « vérifier » ou
« valider » au sens strict un modèle numérique d'un système naturel ouvert : l'accord avec
des observations passées le confirme partiellement, sans prouver qu'il est juste
[@oreskes-1994].
:::

::::: apprenant
## Cinq façons dont un modèle trompe

1. **Hypothèses oubliées.** Chaque expérience du laboratoire affiche ses hypothèses ; un
   tableur ne le fait jamais. Une croissance « de 5 % par an » est une hypothèse, pas une
   donnée.
2. **Fausse précision.** Une sortie avec trois décimales ne vaut pas mieux que l'entrée la
   plus grossière. Si l'on a estimé un taux « à peu près 20 % », annoncer 63,4 % au bout
   du calcul est trompeur.
3. **La moyenne à la place de la distribution.** Un plan construit sur les valeurs moyennes
   échoue en moyenne : c'est le « défaut des moyennes » de Savage [@savage-2009]. Un
   délai moyen de dix jours n'empêche pas un délai de quarante.
4. **Sortie du domaine.** Un modèle ajusté sur une période calme ne dit rien d'une crise.
   Quand le comportement des acteurs dépend de la règle elle-même, la relation observée
   change dès qu'on s'en sert : c'est la critique de Lucas [@lucas-1976].
5. **Incertitude profonde.** Certaines situations n'ont pas de probabilités connues —
   Knight distinguait le **risque** (probabilités connues) de l'**incertitude**
   [@knight-1921]. Un modèle probabiliste y donne une assurance qu'il n'a pas.

::: experience app:/modeles/croissance-exponentielle Mettre un modèle à l'épreuve
Prenez n'importe quelle expérience du laboratoire, notez le résultat, puis changez une
seule hypothèse de 10 %. Si la conclusion s'inverse, elle était fragile.
:::

::: exercice
Un tableur prévoit un chiffre d'affaires de 1 243 500 € dans cinq ans pour l'Atelier
Ferrand (fictif), avec une croissance de 12 % par an. Citez trois questions à poser avant
d'utiliser ce chiffre.
:::

::: correction
- D'où vient le 12 % ? Sur quelle période, et celle-ci ressemble-t-elle aux cinq prochaines
  années ?
- Que devient le résultat avec 6 % ou 18 % ? (Sur cinq ans, le chiffre final baisse
  d'environ 24 % ou monte d'environ 30 %.)
- Quelle précision raisonnable ? « Entre 0,9 et 1,6 million, si rien ne change
  fondamentalement » est plus honnête que 1 243 500 €.
:::
:::::

::::: expert
## Ce que dit la recherche sur l'incertitude des modèles

**Même données, conclusions différentes.** Vingt-neuf équipes d'analystes ont reçu les
mêmes données et la même question (les arbitres donnent-ils plus de cartons rouges aux
joueurs à la peau foncée ?). Vingt ont trouvé un effet significatif, neuf non, avec des
estimations allant d'un effet nul à un effet presque triple [@silberzahn-2018]. Les choix
d'analyse, tous défendables, pèsent autant que les données.

**Flexibilité cachée.** Des choix anodins (quelles variables, quelles exclusions, quand
arrêter de collecter) suffisent à faire apparaître un résultat « significatif » là où il
n'y a rien [@simmons-2011]. Ioannidis en tire l'argument qu'une grande partie des
résultats publiés dans certains domaines sont probablement faux [@ioannidis-2005] — une
thèse discutée, mais qui a beaucoup contribué aux réformes.

**Sensibilité.** Saltelli et ses coauteurs plaident pour des analyses de sensibilité
**globales** (faire varier toutes les entrées ensemble, pas une par une) et, plus
largement, pour des modèles qui disent honnêtement ce qu'ils ignorent
[@saltelli-2008; @saltelli-2020].

**Chaos.** Certains systèmes déterministes simples amplifient des écarts infimes de
conditions initiales, rendant la prévision impossible au-delà d'un horizon
[@lorenz-1963]. Aucune amélioration du modèle n'y change rien.

::: interpretation
D'où les règles de ce laboratoire : chaque résultat de simulation est accompagné de ses
hypothèses, de ses limites, de sa graine et de son nombre de tirages ; les chiffres sont
arrondis à la précision que les entrées justifient ; les expériences invitent à changer
les hypothèses plutôt qu'à lire un chiffre. Un modèle sert à **penser**, pas à décider à
votre place.
:::

Pour les risques extrêmes, rares et mal connus, voir la critique de Taleb
[@taleb-2007], et pour la communication honnête de l'incertitude, Spiegelhalter
[@spiegelhalter-2019].
:::::
