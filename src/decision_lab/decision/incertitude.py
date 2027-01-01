"""Décision sous incertitude : tableau options × scénarios (gains).

Critères classiques : maximin (Wald), maximax, Hurwicz, Laplace, regret minimax
(Savage), valeur espérée ; valeur de l'information parfaite et imparfaite ;
valeur d'attendre avant une décision irréversible.
"""

from __future__ import annotations

from typing import Any

import numpy as np

EPS = 1e-9


def _meilleurs(v: np.ndarray, maxi: bool = True) -> list[int]:
    cible = v.max() if maxi else v.min()
    return [int(i) for i in np.flatnonzero(np.abs(v - cible) < 1e-9)]


def _table(doc: dict[str, Any]) -> tuple[list[str], list[str], np.ndarray, np.ndarray | None]:
    options = doc["options"]
    scenarios = doc["scenarios"]
    G = np.array(doc["gains"], dtype=float)
    if G.shape != (len(options), len(scenarios)):
        raise ValueError("La table des gains doit avoir une ligne par option et une colonne par scénario.")
    probas = doc.get("probabilites")
    P = None
    if probas is not None:
        P = np.array(probas, dtype=float)
        if P.shape != (len(scenarios),) or (P < 0).any() or abs(P.sum() - 1) > 1e-6:
            raise ValueError("Les probabilités doivent être positives, une par scénario, et sommer à 1.")
    return options, scenarios, G, P


def criteres_classiques(doc: dict[str, Any], alpha: float = 0.5) -> dict[str, Any]:
    """doc : {"options": [...], "scenarios": [...], "gains": [[...]], "probabilites": [...]|None}."""
    options, scenarios, G, P = _table(doc)
    regret = G.max(axis=0, keepdims=True) - G
    res: dict[str, Any] = {
        "options": options, "scenarios": scenarios,
        "maximin": {"valeurs": G.min(axis=1).tolist(), "retenues": _meilleurs(G.min(axis=1))},
        "maximax": {"valeurs": G.max(axis=1).tolist(), "retenues": _meilleurs(G.max(axis=1))},
        "hurwicz": {"alpha": alpha, "valeurs": (alpha * G.max(axis=1) + (1 - alpha) * G.min(axis=1)).tolist()},
        "laplace": {"valeurs": G.mean(axis=1).tolist(), "retenues": _meilleurs(G.mean(axis=1))},
        "regret": {"table": regret.tolist(), "max": regret.max(axis=1).tolist(),
                   "retenues": _meilleurs(regret.max(axis=1), maxi=False)},
    }
    res["hurwicz"]["retenues"] = _meilleurs(np.array(res["hurwicz"]["valeurs"]))
    hyp = [
        "Maximin : on juge chaque option sur son pire scénario (prudence maximale).",
        "Maximax : sur son meilleur scénario (optimisme maximal).",
        f"Hurwicz : α × meilleur + (1 − α) × pire, avec α = {alpha:g} (degré d'optimisme choisi).",
        "Laplace : scénarios supposés également probables.",
        "Regret : écart avec la meilleure option du même scénario ; on minimise le regret maximal.",
    ]
    if P is not None:
        ve = G @ P
        res["valeur_esperee"] = {"valeurs": ve.tolist(), "retenues": _meilleurs(ve),
                                 "ecart_type": np.sqrt(((G - ve[:, None]) ** 2) @ P).tolist()}
        res["information_parfaite"] = evpi(G, P)
        hyp.append("Valeur espérée : moyenne des gains pondérée par les probabilités saisies (neutralité face au risque).")
    # Bascule de Hurwicz : valeurs de α où l'option retenue change.
    res["hurwicz"]["bascules"] = _bascules_hurwicz(G)
    return {
        "resultat": res, "hypotheses": hyp,
        "limites": ["Les critères divergent quand les scénarios sont très contrastés : c'est une information sur "
                    "votre attitude face au risque, pas une erreur de calcul.",
                    "Le regret minimax peut changer si l'on ajoute une option, même mauvaise."],
        "avertissements": [] if P is not None else ["Aucune probabilité saisie : valeur espérée et valeur de "
                                                    "l'information non calculées."],
    }


def _bascules_hurwicz(G: np.ndarray) -> list[dict[str, Any]]:
    mx, mn = G.max(axis=1), G.min(axis=1)
    pts = {0.0, 1.0}
    for a in range(len(G)):
        for b in range(a + 1, len(G)):
            den = (mx[a] - mn[a]) - (mx[b] - mn[b])
            if abs(den) > EPS:
                t = (mn[b] - mn[a]) / den
                if 0 < t < 1:
                    pts.add(round(float(t), 12))
    pts = sorted(pts)
    segs: list[dict[str, Any]] = []
    for t0, t1 in zip(pts, pts[1:]):
        tm = (t0 + t1) / 2
        r = _meilleurs(tm * mx + (1 - tm) * mn)
        if segs and segs[-1]["retenues"] == r:
            segs[-1]["a"] = t1
        else:
            segs.append({"de": t0, "a": t1, "retenues": r})
    return segs


def evpi(G: np.ndarray, P: np.ndarray) -> dict[str, Any]:
    """Valeur espérée de l'information parfaite : EV avec information parfaite − meilleure EV."""
    G, P = np.asarray(G, float), np.asarray(P, float)
    ev = G @ P
    avec = float(G.max(axis=0) @ P)
    return {"valeur_esperee_sans_information": float(ev.max()), "valeur_esperee_information_parfaite": avec,
            "evpi": avec - float(ev.max())}


def evsi(G: np.ndarray, P: np.ndarray, vraisemblances: np.ndarray) -> dict[str, Any]:
    """Valeur espérée d'une information imparfaite.
    vraisemblances[s, k] = P(signal k | scénario s)."""
    G, P, L = np.asarray(G, float), np.asarray(P, float), np.asarray(vraisemblances, float)
    if L.shape[0] != len(P) or not np.allclose(L.sum(axis=1), 1.0, atol=1e-6):
        raise ValueError("Chaque ligne de vraisemblances (un scénario) doit sommer à 1.")
    p_signal = P @ L  # P(k)
    posterieures = []
    total = 0.0
    choix = []
    for k in range(L.shape[1]):
        if p_signal[k] < EPS:
            posterieures.append([0.0] * len(P))
            choix.append(None)
            continue
        post = P * L[:, k] / p_signal[k]
        ev = G @ post
        total += p_signal[k] * ev.max()
        posterieures.append(post.tolist())
        choix.append(_meilleurs(ev))
    sans = float((G @ P).max())
    parfaite = evpi(G, P)["evpi"]
    return {"p_signal": p_signal.tolist(), "posterieures": posterieures, "choix_selon_signal": choix,
            "valeur_esperee_information_imparfaite": total, "evsi": total - sans, "evpi": parfaite,
            "efficacite": (total - sans) / parfaite if parfaite > EPS else None}


def information(doc: dict[str, Any]) -> dict[str, Any]:
    """doc : table des gains + probabilités + (facultatif) vraisemblances d'un signal et son coût."""
    options, scenarios, G, P = _table(doc)
    if P is None:
        raise ValueError("La valeur de l'information demande des probabilités de scénarios.")
    res: dict[str, Any] = {"parfaite": evpi(G, P)}
    cout = float(doc.get("cout_information", 0.0))
    if doc.get("vraisemblances") is not None:
        res["imparfaite"] = evsi(G, P, np.array(doc["vraisemblances"], float))
        res["imparfaite"]["gain_net"] = res["imparfaite"]["evsi"] - cout
    res["cout_information"] = cout
    return {
        "resultat": res,
        "hypotheses": ["Neutralité face au risque : on compare des valeurs espérées.",
                       "Les probabilités a priori et la fiabilité du signal sont supposées connues ; "
                       "elles sont elles-mêmes incertaines.",
                       "Mise à jour bayésienne : P(scénario | signal) ∝ P(signal | scénario) × P(scénario)."],
        "limites": ["L'information parfaite n'existe presque jamais : l'EVPI est un plafond, "
                    "ce qu'il ne faut jamais payer plus cher.",
                    "Une information qui ne peut changer aucun choix a une valeur nulle, même si elle est intéressante."],
        "avertissements": [],
    }


def valeur_attente(doc: dict[str, Any]) -> dict[str, Any]:
    """Décider maintenant (irréversible) ou attendre d'en savoir plus.
    doc : table des gains + probabilités + `cout_attente` + `revelation` ∈ [0,1]
    (part d'incertitude levée en attendant : 1 = on saura quel scénario se réalise)."""
    options, scenarios, G, P = _table(doc)
    if P is None:
        raise ValueError("Il faut des probabilités de scénarios.")
    cout = float(doc.get("cout_attente", 0.0))
    q = float(doc.get("revelation", 1.0))
    maintenant = float((G @ P).max())
    # Avec probabilité q on apprend le scénario ; sinon on décide comme maintenant.
    plus_tard = q * float(G.max(axis=0) @ P) + (1 - q) * maintenant - cout
    return {
        "resultat": {"decider_maintenant": maintenant, "attendre": plus_tard, "valeur_attente": plus_tard - maintenant,
                     "cout_attente": cout, "revelation": q,
                     "cout_attente_seuil": q * evpi(G, P)["evpi"]},
        "hypotheses": ["Décider maintenant engage de façon irréversible ; attendre coûte `cout_attente` "
                       "(occasion manquée, retard) mais révèle le scénario avec la probabilité `revelation`.",
                       "Attendre vaut la peine tant que le coût d'attente reste sous le seuil affiché."],
        "limites": ["Modèle à une seule période d'attente ; dans la réalité, l'information arrive progressivement."],
        "avertissements": [],
    }
