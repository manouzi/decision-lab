"""Science de la décision : structuration, méthodes multicritères, incertitude,
valeur de l'information, arbres, coût-bénéfice.

Principes (voir docs/contrats/CONTRATS.md §0 et §5) :
- une contrainte est éliminatoire, un poids est une préférence ;
- un critère `qualitatif` n'entre jamais dans un calcul numérique ;
- un critère `ordinal` n'entre dans une somme pondérée que si l'utilisateur
  l'a explicitement accepté (`conversion_numerique: true`) ; les méthodes
  qui n'ont besoin que d'un ordre (Pareto, surclassement, lexicographique,
  seuils) l'utilisent directement ;
- chaque résultat porte ses hypothèses, ses limites et le maillon le plus fragile ;
- l'ordre des options est toujours l'ordre de saisie.
"""

from decision_lab.decision.modele import Probleme, lire_probleme  # noqa: F401
