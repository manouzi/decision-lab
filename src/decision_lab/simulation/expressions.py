"""Analyseur d'expressions restreint (liste blanche sur l'AST), vectorisé avec NumPy.

Jamais d'`eval` : l'expression est analysée par `ast.parse`, chaque nœud est vérifié
contre une liste blanche, puis interprété récursivement sur des tableaux NumPy.

Autorisé : nombres, noms de variables déclarées, + - * / // % **, comparaisons,
and / or / not, `a if condition else b`, et les fonctions de FONCTIONS.
"""

from __future__ import annotations

import ast
from typing import Any, Callable

import numpy as np

LONGUEUR_MAX = 600
NOEUDS_MAX = 300
EXPOSANT_MAX = 100


class ErreurExpression(ValueError):
    pass


def _min(*a):
    if len(a) < 2:
        raise ErreurExpression("min() attend au moins deux arguments")
    r = a[0]
    for x in a[1:]:
        r = np.minimum(r, x)
    return r


def _max(*a):
    if len(a) < 2:
        raise ErreurExpression("max() attend au moins deux arguments")
    r = a[0]
    for x in a[1:]:
        r = np.maximum(r, x)
    return r


FONCTIONS: dict[str, tuple[Callable[..., Any], int | None]] = {
    "min": (_min, None), "max": (_max, None),
    "abs": (np.abs, 1), "racine": (np.sqrt, 1), "sqrt": (np.sqrt, 1),
    "exp": (np.exp, 1), "log": (np.log, 1), "ln": (np.log, 1),
    "arrondi": (np.round, 1), "plancher": (np.floor, 1), "plafond": (np.ceil, 1),
    "borner": (lambda x, a, b: np.clip(x, a, b), 3), "clip": (lambda x, a, b: np.clip(x, a, b), 3),
    "si": (lambda c, a, b: np.where(c, a, b), 3),
}

_BINAIRES = {ast.Add: np.add, ast.Sub: np.subtract, ast.Mult: np.multiply, ast.Div: np.divide,
             ast.FloorDiv: np.floor_divide, ast.Mod: np.mod, ast.Pow: np.power}
_COMPARAISONS = {ast.Lt: np.less, ast.LtE: np.less_equal, ast.Gt: np.greater, ast.GtE: np.greater_equal,
                 ast.Eq: np.equal, ast.NotEq: np.not_equal}
_AUTORISES = (ast.Expression, ast.BinOp, ast.UnaryOp, ast.Compare, ast.BoolOp, ast.IfExp, ast.Name, ast.Load,
              ast.Constant, ast.Call, ast.And, ast.Or, ast.Not, ast.USub, ast.UAdd,
              *_BINAIRES, *_COMPARAISONS)


def analyser(texte: str, noms: set[str]) -> ast.Expression:
    """Vérifie l'expression ; renvoie son AST. Lève ErreurExpression avec un message compréhensible."""
    if not isinstance(texte, str) or not texte.strip():
        raise ErreurExpression("expression vide")
    if len(texte) > LONGUEUR_MAX:
        raise ErreurExpression(f"expression trop longue (au plus {LONGUEUR_MAX} caractères)")
    try:
        arbre = ast.parse(texte.strip(), mode="eval")
    except SyntaxError as e:
        raise ErreurExpression(f"syntaxe invalide : {e.msg}") from e
    n = 0
    for noeud in ast.walk(arbre):
        n += 1
        if n > NOEUDS_MAX:
            raise ErreurExpression("expression trop complexe")
        if not isinstance(noeud, _AUTORISES):
            raise ErreurExpression(f"élément non autorisé : {type(noeud).__name__}")
        if isinstance(noeud, ast.Constant) and (isinstance(noeud.value, bool) or not isinstance(noeud.value, (int, float))):
            raise ErreurExpression("seuls les nombres sont autorisés comme constantes")
        if isinstance(noeud, ast.Name) and noeud.id not in noms and noeud.id not in FONCTIONS:
            raise ErreurExpression(f"nom inconnu : {noeud.id}")
        if isinstance(noeud, ast.Call):
            if not isinstance(noeud.func, ast.Name) or noeud.func.id not in FONCTIONS:
                raise ErreurExpression("seules les fonctions de la liste sont autorisées : " + ", ".join(sorted(FONCTIONS)))
            if noeud.keywords:
                raise ErreurExpression("arguments nommés non autorisés")
            attendu = FONCTIONS[noeud.func.id][1]
            if attendu is not None and len(noeud.args) != attendu:
                raise ErreurExpression(f"{noeud.func.id}() attend {attendu} argument(s)")
        if isinstance(noeud, ast.BinOp) and isinstance(noeud.op, ast.Pow) and isinstance(noeud.right, ast.Constant):
            if abs(noeud.right.value) > EXPOSANT_MAX:
                raise ErreurExpression("exposant trop grand")
    return arbre


def noms_utilises(arbre: ast.AST) -> set[str]:
    return {n.id for n in ast.walk(arbre) if isinstance(n, ast.Name) and n.id not in FONCTIONS}


def _eval(n: ast.AST, env: dict[str, Any]) -> Any:
    if isinstance(n, ast.Expression):
        return _eval(n.body, env)
    if isinstance(n, ast.Constant):
        return float(n.value)
    if isinstance(n, ast.Name):
        return env[n.id]
    if isinstance(n, ast.BinOp):
        a, b = _eval(n.left, env), _eval(n.right, env)
        if isinstance(n.op, ast.Pow):
            b_arr = np.asarray(b)
            if np.any(np.abs(b_arr) > EXPOSANT_MAX):
                raise ErreurExpression("exposant trop grand")
        return _BINAIRES[type(n.op)](a, b)
    if isinstance(n, ast.UnaryOp):
        v = _eval(n.operand, env)
        if isinstance(n.op, ast.USub):
            return np.negative(v)
        if isinstance(n.op, ast.UAdd):
            return v
        return np.logical_not(v)
    if isinstance(n, ast.Compare):
        gauche = _eval(n.left, env)
        res = None
        for op, droite_n in zip(n.ops, n.comparators):
            droite = _eval(droite_n, env)
            r = _COMPARAISONS[type(op)](gauche, droite)
            res = r if res is None else np.logical_and(res, r)
            gauche = droite
        return res
    if isinstance(n, ast.BoolOp):
        vals = [_eval(v, env) for v in n.values]
        f = np.logical_and if isinstance(n.op, ast.And) else np.logical_or
        r = vals[0]
        for v in vals[1:]:
            r = f(r, v)
        return r
    if isinstance(n, ast.IfExp):
        return np.where(_eval(n.test, env), _eval(n.body, env), _eval(n.orelse, env))
    if isinstance(n, ast.Call):
        f = FONCTIONS[n.func.id][0]
        return f(*[_eval(a, env) for a in n.args])
    raise ErreurExpression(f"élément non autorisé : {type(n).__name__}")


def evaluer(arbre: ast.Expression, env: dict[str, Any], n: int | None = None) -> np.ndarray:
    with np.errstate(all="ignore"):
        r = _eval(arbre, env)
    r = np.asarray(r, dtype=float)
    if n is not None and r.ndim == 0:
        r = np.full(n, float(r))
    return r


def calculer(texte: str, env: dict[str, Any]) -> np.ndarray:
    """Raccourci : analyse + évaluation."""
    return evaluer(analyser(texte, set(env)), env)


__all__ = ["ErreurExpression", "FONCTIONS", "analyser", "evaluer", "calculer", "noms_utilises"]
