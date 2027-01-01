"""Règles explicites d'examen d'une affirmation (sans IA).

Chaque règle repère un *indice de surface* dans le texte (un mot, une tournure)
ou une *lacune* dans l'examen (aucune condition de réfutation, preuve unique…)
et pose une question. Une règle déclenchée n'est pas une erreur : c'est une
invitation à vérifier. À l'inverse, une règle muette ne prouve rien.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field


def normaliser(texte: str) -> str:
    t = unicodedata.normalize("NFKD", texte or "")
    t = "".join(c for c in t if not unicodedata.combining(c)).lower()
    return t.replace("’", "'")


@dataclass(frozen=True)
class RegleTexte:
    id: str
    titre: str
    motifs: tuple[str, ...]  # expressions régulières sur le texte normalisé
    question: str
    explication: str
    gravite: str = "question"  # "question" | "attention"
    exclusions: tuple[str, ...] = field(default_factory=tuple)


_B = r"(?<![a-z0-9])"  # début de mot (sans accents après normalisation)
_E = r"(?![a-z0-9])"


def _mots(*mots: str) -> tuple[str, ...]:
    return tuple(_B + m + _E for m in mots)


REGLES_TEXTE: tuple[RegleTexte, ...] = (
    RegleTexte(
        "absolu", "Formulation absolue",
        _mots("toujours", "jamais", "tous", "toutes", "aucun", "aucune", "personne ne", "tout le monde",
              "forcement", "necessairement", "impossible", "garanti", "garantie", "sans exception",
              "100 ?%", "certainement", "a coup sur", "sans aucun doute", "evidemment", "prouve"),
        "Un seul contre-exemple suffirait-il à rendre l'affirmation fausse ? Une version nuancée (« souvent », « dans tel contexte ») serait-elle plus juste ?",
        "Les mots absolus rendent une affirmation fragile : elle tombe au premier contre-exemple. Ils signalent parfois une conviction plus qu'un constat.",
        "attention"),
    RegleTexte(
        "causalite", "Lien de cause affirmé",
        _mots("parce que", "a cause de", "grace a", "provoque", "provoquent", "entraine", "entrainent",
              "cause", "causent", "fait que", "explique", "expliquent", "conduit a", "mene a",
              "augmente", "diminue", "ameliore", "degrade")
        # « rendre » pronominal (se rendre quelque part) n'est pas un lien de cause
        + (r"(?<![a-z])(?<!se )(?<!me )(?<!te )(?<!nous )(?<!vous )rend(?:ent)?(?![a-z])",),
        "Le lien est-il causal, ou seulement une association ? Une troisième cause pourrait-elle expliquer les deux ? Le sens de la cause pourrait-il être inverse ?",
        "Constater que deux choses vont ensemble ne montre pas que l'une produit l'autre. Il faut exclure le hasard, la cause commune et la causalité inverse."),
    RegleTexte(
        "consensus", "Appel au consensus ou à l'évidence",
        _mots("tout le monde sait", "on sait que", "il est bien connu", "chacun sait", "il est clair que",
              "il est evident", "de toute evidence", "personne ne conteste"),
        "Qui sait cela, exactement, et comment ? Pouvez-vous citer une source vérifiable ?",
        "« Tout le monde sait » remplace souvent une preuve par une impression de consensus."),
    RegleTexte(
        "autorite", "Appel à une autorité non précisée",
        _mots("les etudes montrent", "une etude", "des etudes", "les experts", "selon les experts",
              "les scientifiques", "la science", "les chercheurs", "un medecin", "les specialistes"),
        "Quelle étude, quels experts ? Sur quel échantillon, avec quelle méthode ? D'autres travaux disent-ils le contraire ?",
        "Une autorité est un indice, pas une preuve. Sans référence précise, l'affirmation ne peut pas être vérifiée."),
    RegleTexte(
        "chiffre", "Chiffre à sourcer",
        (r"\d+(?:[.,]\d+)? ?(?:%|pour ?cent|fois|x(?![a-z]))", r"(?<![a-z])(?:la moitie|un tiers|un quart|double|triple)(?![a-z])"),
        "D'où vient ce chiffre ? Par rapport à quelle base (taux de base) ? Quelle est sa marge d'incertitude ?",
        "Un chiffre donne une impression de précision. Sans source, sans base de comparaison ni incertitude, il peut tromper."),
    RegleTexte(
        "vague", "Terme vague",
        _mots("beaucoup", "souvent", "la plupart", "rapidement", "enormement", "tres", "efficace", "meilleur",
              "meilleure", "mieux", "bien plus", "significatif", "important", "importante", "nombreux", "nombreuses"),
        "Comment mesureriez-vous ce terme ? À partir de quel seuil l'affirmation serait-elle vraie ?",
        "Un terme vague rend l'affirmation impossible à réfuter : on peut toujours déplacer le seuil."),
    RegleTexte(
        "futur", "Prédiction",
        _mots("va", "vont", "sera", "seront", "finira", "finiront", "deviendra", "deviendront", "bientot", "a l'avenir", "demain"),
        "À quel horizon ? Avec quelle probabilité ? Qu'observeriez-vous, et quand, si la prédiction était fausse ?",
        "Une prédiction sans horizon ni probabilité ne peut jamais être démentie."),
    RegleTexte(
        "valeur", "Jugement de valeur ou prescription",
        _mots("il faut", "on doit", "devrait", "devraient", "il ne faut pas", "bien", "mal", "juste", "injuste",
              "normal", "anormal", "inacceptable"),
        "Quelle partie est un fait (vérifiable) et quelle partie est une valeur (un choix) ? Sur quelles valeurs repose la prescription ?",
        "Un « il faut » mélange souvent des faits (ce qui marche) et des valeurs (ce qui compte). Les séparer clarifie le désaccord."),
    RegleTexte(
        "anecdote", "Expérience personnelle ou cas isolé",
        _mots("j'ai vu", "j'ai constate", "personnellement", "mon ami", "ma mere", "mon pere", "un collegue",
              "une fois", "chez moi", "dans mon cas", "je connais"),
        "Ce cas est-il représentatif ? Combien de cas contraires n'ont pas été remarqués ?",
        "Un cas vécu est frappant et mémorable, mais il peut être exceptionnel. Il suggère une hypothèse, il ne la prouve pas."),
    RegleTexte(
        "dilemme", "Alternative binaire",
        (r"(?<![a-z])soit\b.+\bsoit(?![a-z])", r"(?<![a-z])ou bien(?![a-z])", _B + "seule (?:solution|option|possibilite)" + _E,
         _B + "pas d'autre choix" + _E),
        "N'existe-t-il vraiment que ces deux options ? Une troisième voie, un mélange ou un report sont-ils possibles ?",
        "Présenter deux options seulement peut masquer les autres (faux dilemme)."),
    RegleTexte(
        "generalisation", "Généralisation à un groupe",
        (r"(?<![a-z])les [a-z]+ (?:sont|font|aiment|veulent|pensent|ne)(?![a-z])",),
        "Tous les membres du groupe ? Quelle proportion, et comment le savez-vous ?",
        "Attribuer une propriété à tout un groupe efface la variation à l'intérieur du groupe."),
)


def analyser_texte(affirmation: str) -> list[dict]:
    """Applique les règles de surface ; renvoie les règles déclenchées avec leurs extraits."""
    texte = normaliser(affirmation)
    meme_longueur = len(texte) == len(affirmation or "")  # vrai pour le français courant (lettres précomposées)
    trouves = []
    for r in REGLES_TEXTE:
        extraits = []
        for motif in r.motifs:
            for m in re.finditer(motif, texte):
                extrait = affirmation[m.start():m.end()] if meme_longueur else m.group(0)
                extraits.append(extrait.strip())
        if extraits:
            trouves.append({"id": r.id, "titre": r.titre, "gravite": r.gravite, "extraits": sorted(set(extraits))[:5],
                            "question": r.question, "explication": r.explication, "type": "texte"})
    return trouves


# ----------------------------------------------------------------- lacunes de l'examen

STATUTS_FRAGILITE = {"fait": 0, "observation": 1, "hypothese": 2, "intuition": 3}


def _non_vides(liste) -> list:
    sortie = []
    for x in liste or []:
        if isinstance(x, dict):
            if str(x.get("texte", "")).strip():
                sortie.append(x)
        elif str(x).strip():
            sortie.append(x)
    return sortie


def analyser_examen(examen: dict) -> list[dict]:
    """Repère les lacunes structurelles d'un examen (ce qui n'a pas été fait)."""
    lacunes = []

    def ajouter(id_, titre, question, explication, gravite="question"):
        lacunes.append({"id": id_, "titre": titre, "gravite": gravite, "extraits": [], "question": question,
                        "explication": explication, "type": "examen"})

    preuves = _non_vides(examen.get("preuves"))
    pour = [p for p in preuves if p.get("sens", "pour") == "pour"]
    contre = [p for p in preuves if p.get("sens") == "contre"]
    if not _non_vides(examen.get("conditions_refutation")):
        ajouter("refutation", "Aucune condition de réfutation",
                "Qu'est-ce qui, si vous l'observiez, vous ferait abandonner ou réviser cette affirmation ?",
                "Une affirmation que rien ne pourrait démentir ne peut pas être mise à l'épreuve. C'est souvent le signe d'une conviction plutôt que d'une hypothèse.",
                "attention")
    if len(pour) == 0:
        ajouter("sans-preuve", "Aucune preuve favorable notée",
                "Sur quoi repose l'affirmation ? Notez les éléments qui la soutiennent, même faibles.",
                "Sans preuve explicite, on ne peut pas juger de sa solidité.")
    elif len(pour) == 1:
        ajouter("preuve-unique", "Une seule preuve",
                "Existe-t-il une seconde source, indépendante de la première ?",
                "Une conclusion appuyée sur une seule preuve hérite de toute sa fragilité.", "attention")
    if preuves and not contre and not _non_vides(examen.get("contre_exemples")) and not _non_vides(examen.get("arguments_opposes")):
        ajouter("un-seul-cote", "Preuves d'un seul côté",
                "Avez-vous cherché activement ce qui contredit l'affirmation ? Que dirait la personne la plus compétente qui n'est pas d'accord ?",
                "Ne relever que ce qui confirme est la signature du biais de confirmation.", "attention")
    if not _non_vides(examen.get("explications_alternatives")):
        ajouter("alternatives", "Aucune explication alternative",
                "Quelles autres explications rendraient compte des mêmes observations ?",
                "Tant qu'on n'a pas éliminé les autres explications, on ne peut pas retenir la sienne.")
    if not _non_vides(examen.get("hypotheses_implicites")):
        ajouter("implicites", "Hypothèses implicites non explicitées",
                "Que faut-il supposer vrai pour que l'affirmation tienne ?",
                "Ce qu'un raisonnement suppose sans le dire est souvent son point le plus fragile.")
    if not _non_vides(examen.get("acteurs")):
        ajouter("interets", "Intérêts des acteurs non examinés",
                "Qui a intérêt à ce que l'on croie cette affirmation ? Et à ce qu'on la rejette ?",
                "Les sources ne sont pas neutres ; leurs intérêts n'invalident pas leurs arguments, mais invitent à les vérifier.")
    if not _non_vides(examen.get("informations_manquantes")):
        ajouter("manques", "Informations manquantes non listées",
                "Quelle information, si vous l'aviez, changerait le plus votre jugement ?",
                "Nommer ce que l'on ignore protège de la fausse certitude.")
    conf = examen.get("confiance_initiale")
    if isinstance(conf, (int, float)) and conf >= 85 and pour:
        faibles = [p for p in pour if p.get("statut") in ("intuition", "hypothese") or p.get("force") == "faible"]
        if len(faibles) == len(pour):
            ajouter("confiance", "Confiance élevée, preuves fragiles",
                    "Votre confiance est-elle proportionnée aux preuves notées ?",
                    "Une conclusion n'est jamais plus solide que son maillon le plus fragile.", "attention")
    return lacunes


def maillon_faible(examen: dict) -> dict | None:
    """Preuve favorable la plus fragile (contrat §2 : maillon_faible)."""
    pour = [p for p in _non_vides(examen.get("preuves")) if p.get("sens", "pour") == "pour"]
    if not pour:
        return None
    pire = max(pour, key=lambda p: (STATUTS_FRAGILITE.get(p.get("statut", "intuition"), 3),
                                     {"faible": 2, "moyenne": 1, "forte": 0}.get(p.get("force", "moyenne"), 1)))
    return {"ref": pire.get("texte", "")[:120], "statut": pire.get("statut", "intuition")}


RUBRIQUES = ("preuves", "hypotheses_implicites", "contre_exemples", "explications_alternatives",
             "informations_manquantes", "biais", "acteurs", "arguments_opposes", "conditions_refutation")


def bilan(examen: dict) -> dict:
    preuves = _non_vides(examen.get("preuves"))
    remplies = {r: len(_non_vides(examen.get(r))) for r in RUBRIQUES}
    return {
        "rubriques": remplies,
        "rubriques_examinees": sum(1 for v in remplies.values() if v),
        "preuves_pour": sum(1 for p in preuves if p.get("sens", "pour") == "pour"),
        "preuves_contre": sum(1 for p in preuves if p.get("sens") == "contre"),
        "evolution_confiance": (examen.get("confiance_finale") - examen.get("confiance_initiale"))
        if isinstance(examen.get("confiance_finale"), (int, float)) and isinstance(examen.get("confiance_initiale"), (int, float)) else None,
    }


LIMITES_OUTIL = [
    "L'outil ne comprend pas le sens de votre affirmation : il repère des mots et des tournures, et vérifie ce que vous avez rempli.",
    "Une règle déclenchée n'est pas une erreur, et une règle muette ne garantit rien : « il pleut toujours à Brest » déclenche la règle des absolus, une contre-vérité subtile ne déclenche rien.",
    "Il ne vérifie aucun fait et ne consulte aucune source : la qualité de l'examen dépend de vos réponses.",
    "Les mots repérés dépendent du français courant ; négations, ironie et citations peuvent tromper les règles.",
]
