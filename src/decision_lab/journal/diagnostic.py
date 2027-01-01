"""Diagnostic rétrospectif guidé : questionnaire et règles explicites.

Le questionnaire ne juge pas à la place de l'utilisateur : chaque règle est
affichée telle quelle, produit une *piste* (jamais un verdict), et c'est
l'utilisateur qui retient, ou non, les catégories qui lui paraissent justes.

Principe directeur (Annie Duke, « resulting » ; Kahneman, biais rétrospectif) :
on juge une décision par ce qui était connaissable au moment de décider,
pas par son résultat.
"""

from __future__ import annotations

from typing import Any

OUI_NON = [{"id": "oui", "libelle": "Oui"}, {"id": "non", "libelle": "Non"},
           {"id": "incertain", "libelle": "Je ne sais pas"}]

QUESTIONS: list[dict[str, Any]] = [
    {"id": "resultat", "texte": "Le résultat observé ressemble-t-il à ce que vous aviez anticipé ?",
     "options": [{"id": "conforme", "libelle": "Oui, globalement"}, {"id": "partiel", "libelle": "En partie"},
                 {"id": "contraire", "libelle": "Non, plutôt l'inverse"}]},
    {"id": "meme_decision",
     "texte": "Avec uniquement les informations dont vous disposiez alors, reprendriez-vous la même décision ?",
     "aide": "Faites abstraction de ce que vous savez aujourd'hui.", "options": OUI_NON},
    {"id": "hypothese_fausse", "texte": "Une des hypothèses consignées s'est-elle révélée fausse ?",
     "options": OUI_NON, "precision": "hypotheses"},
    {"id": "element_connaissable",
     "texte": "L'élément qui a le plus pesé sur le résultat était-il connaissable au moment de décider, "
              "avec un effort raisonnable ?",
     "options": [*OUI_NON, {"id": "aucun", "libelle": "Aucun élément ne se détache"}]},
    {"id": "element_ignore", "texte": "Une information disponible à l'époque a-t-elle été négligée ?",
     "options": OUI_NON},
    {"id": "erreur_raisonnement",
     "texte": "En relisant vos raisons, repérez-vous une faille : option oubliée, calcul erroné, "
              "biais reconnu, conclusion qui ne découle pas des raisons ?",
     "options": OUI_NON},
    {"id": "contexte_change",
     "texte": "Le contexte a-t-il changé après la décision, d'une façon qu'on ne pouvait pas raisonnablement anticiper ?",
     "options": OUI_NON},
    {"id": "hasard", "texte": "Le résultat dépendait-il fortement du hasard (chance, moment, tirage) ?",
     "options": OUI_NON},
]

CATEGORIES = {
    "bonne_decision_mauvais_resultat": "Bonne décision, mauvais résultat",
    "mauvaise_decision_bon_resultat": "Mauvaise décision, bon résultat",
    "hypothese_incorrecte": "Hypothèse incorrecte",
    "information_imprevisible": "Information imprévisible",
    "erreur_raisonnement": "Erreur de raisonnement",
    "changement_contexte": "Changement de contexte",
}

# Chaque règle : (catégorie, condition lisible, fonction, explication).
def _solide(r: dict[str, str]) -> bool:
    return r.get("meme_decision") == "oui" and r.get("erreur_raisonnement") == "non" \
        and r.get("element_ignore") != "oui"


def _fragile(r: dict[str, str]) -> bool:
    return r.get("meme_decision") == "non" or r.get("erreur_raisonnement") == "oui" \
        or r.get("element_ignore") == "oui"


REGLES = [
    ("bonne_decision_mauvais_resultat",
     "vous reprendriez la même décision, sans faille ni information négligée, ET le résultat diffère de l'anticipation",
     lambda r: _solide(r) and r.get("resultat") in ("partiel", "contraire"),
     "Le processus semble avoir été sain : l'écart tient peut-être à l'incertitude, qui existait vraiment. "
     "Un mauvais résultat ne prouve pas une mauvaise décision."),
    ("mauvaise_decision_bon_resultat",
     "vous ne reprendriez pas la décision, OU une faille ou une information négligée est reconnue, ET le résultat est conforme",
     lambda r: _fragile(r) and r.get("resultat") == "conforme",
     "Le résultat est bon, mais le processus présente une faiblesse que vous identifiez vous-même : "
     "la chance a peut-être compensé. Attention à ne pas reproduire le raisonnement."),
    ("hypothese_incorrecte", "une hypothèse consignée s'est révélée fausse",
     lambda r: r.get("hypothese_fausse") == "oui",
     "Notez quelle hypothèse, et ce qui aurait permis de la tester plus tôt."),
    ("information_imprevisible", "l'élément déterminant n'était pas connaissable au moment de décider",
     lambda r: r.get("element_connaissable") == "non",
     "Une information inaccessible ne se reproche pas ; elle peut en revanche inviter à garder plus de marge "
     "ou de réversibilité."),
    ("erreur_raisonnement", "une faille de raisonnement est reconnue, OU une information disponible a été négligée",
     lambda r: r.get("erreur_raisonnement") == "oui" or r.get("element_ignore") == "oui",
     "C'est la catégorie la plus utile pour progresser : décrivez la faille précisément."),
    ("changement_contexte", "le contexte a changé après la décision d'une façon non anticipable",
     lambda r: r.get("contexte_change") == "oui",
     "La décision a été prise dans un autre monde. La question devient : fallait-il prévoir un point de "
     "réévaluation plus tôt ?"),
]


def questions() -> dict[str, Any]:
    return {"questions": QUESTIONS, "categories": CATEGORIES,
            "regles": [{"categorie": c, "libelle": CATEGORIES[c], "condition": cond} for c, cond, _, _ in REGLES]}


def diagnostiquer(reponses: dict[str, str]) -> dict[str, Any]:
    valides = {q["id"]: {o["id"] for o in q["options"]} for q in QUESTIONS}
    inconnues = [k for k, v in reponses.items() if k in valides and v not in valides[k]]
    if inconnues:
        raise ValueError(f"réponse invalide pour : {', '.join(inconnues)}")
    pistes = [{"categorie": c, "libelle": CATEGORIES[c], "condition": cond, "explication": expl}
              for c, cond, f, expl in REGLES if f(reponses)]
    a_explorer = [CATEGORIES[c] for c, q in (("hypothese_incorrecte", "hypothese_fausse"),
                                             ("changement_contexte", "contexte_change"),
                                             ("information_imprevisible", "element_connaissable"))
                  if reponses.get(q) == "incertain"]
    alertes = []
    if reponses.get("resultat") == "contraire" and reponses.get("meme_decision") == "non" \
            and reponses.get("erreur_raisonnement") != "oui" and reponses.get("element_ignore") != "oui" \
            and reponses.get("element_connaissable") != "oui":
        alertes.append("Biais rétrospectif possible : vous ne reprendriez pas la décision, sans identifier "
                       "de faille ni d'information négligée ou connaissable. Est-ce le résultat qui parle ?")
    if reponses.get("hasard") == "oui" and reponses.get("resultat") in ("partiel", "contraire") and not _fragile(reponses):
        alertes.append("Vous indiquez un fort rôle du hasard : un seul résultat ne permet pas de juger la décision.")
    manquantes = [q["id"] for q in QUESTIONS if q["id"] not in reponses]
    return {
        "pistes": pistes,
        "a_explorer": a_explorer,
        "alertes": alertes,
        "questions_sans_reponse": manquantes,
        "rappel": "Ces pistes découlent mécaniquement de vos réponses, selon les règles affichées. "
                  "Elles ne remplacent pas votre jugement : retenez seulement celles qui vous paraissent justes.",
    }
