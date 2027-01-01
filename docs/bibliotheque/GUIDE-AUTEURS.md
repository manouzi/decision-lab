# Écrire dans la bibliothèque — guide des auteurs

Construire : `uv run decision-lab-docs` (sortie `docs/site/`, servie en `/bibliotheque/`,
lisible aussi en `file://`). Vérifier : `uv run decision-lab-docs --verifier` (code 1 en cas
d'erreur). Ce fichier n'est pas publié.

## Où écrire
`docs/bibliotheque/NN-slug/<page>.md`. Le **numéro** rattache au chapitre (le slug est libre,
mais un seul dossier par numéro ; slugs conseillés dans `src/decision_lab/bibliotheque/chapitres.py`) :
`01-mieux-reflechir 02-systemes-complexes 03-structurer-decision 04-probabilites
05-incertitudes 06-modeles-mentaux 07-biais-cognitifs 08-simulations 09-long-terme
10-strategie 11-interactions-humaines 12-limites-des-modeles 13-architecture
14-journal-technique 15-musee-des-erreurs 16-experiences 17-absence 18-glossaire`.
Pages des autres rôles dans un chapitre partagé : `<rôle>-<sujet>.md`. Un `index.md`
facultatif sert d'introduction au chapitre. Pas de sous-dossier de pages.
Images, SVG : à côté des pages, lien relatif (`![Légende](schema.svg "Titre")`).

## En-tête (obligatoire)
```yaml
---
titre: "…"
resume: "une phrase"
duree: 5        # 5, 15 ou 60
ordre: 10
auteur: "modélisation"
---
```

## Blocs
```
::: directeur            ::: fait [précision]        ::: experience app:/futurs Titre
::: apprenant            ::: theorie                 ::: attention
::: expert               ::: hypothese               ::: exercice Titre
                         ::: interpretation          ::: correction (repliée)
::: marge (note en marge)  ::: formule  ::: figure Légende
```
Fermer par `:::`. Imbriquer : le bloc extérieur prend plus de deux-points
(`:::: expert` … `::: hypothese` … `:::` … `::::`). Un `:::` oublié fait échouer la vérification.

## Liens, citations, glossaire, formules
- Autre page : `[texte](../08-simulations/monte-carlo.md#section)` (chemin relatif vers le `.md`).
- Laboratoire : `[ouvrir](app:/futurs)` ou bloc `::: experience app:/modeles/cout-opportunite Titre`.
- Citation : `[@cle]`, `[@cle, p. 12]`, `[@a; @b]`. Clés dans `references.yaml` (demander à
  pédagogie d'ajouter une source **réelle et vérifiable** : auteurs, titre, année, DOI/ISBN/éditeur).
- Glossaire : `[[Terme]]` ou `[[id|texte]]` (entrées dans `18-glossaire/glossaire.yaml`).
- Note de bas de page `[^1]` : affichée en marge sur grand écran.
- Formules : `$\theta$`, `$$\mathbb{E}[X] = \sum_i p_i x_i$$` (sous-ensemble de LaTeX :
  lettres grecques, indices, exposants, `\frac`, `\sqrt`, `\text`, `\mathbb`).

## Règles de fond
Trois niveaux par page quand c'est pertinent. Distinguer fait / théorie / hypothèse /
interprétation. Aucune référence inventée. Données fictives (Inès Marchal, Théo Brun, Atelier Ferrand).
