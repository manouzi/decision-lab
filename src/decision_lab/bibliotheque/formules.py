"""Rendu minimal des formules `$...$` et `$$...$$` : un sous-ensemble de LaTeX
converti en Unicode et en HTML (indices, exposants, fractions), sans bibliothèque
externe ni appel réseau. Ce n'est pas un moteur TeX : les formules restent simples."""

from __future__ import annotations

import html
import re

GREC = {
    "alpha": "α", "beta": "β", "gamma": "γ", "delta": "δ", "epsilon": "ε", "varepsilon": "ε",
    "zeta": "ζ", "eta": "η", "theta": "θ", "lambda": "λ", "mu": "μ", "nu": "ν", "xi": "ξ",
    "pi": "π", "rho": "ρ", "sigma": "σ", "tau": "τ", "phi": "φ", "varphi": "φ", "chi": "χ",
    "psi": "ψ", "omega": "ω", "Gamma": "Γ", "Delta": "Δ", "Theta": "Θ", "Lambda": "Λ",
    "Pi": "Π", "Sigma": "Σ", "Phi": "Φ", "Omega": "Ω",
}
SYMBOLES = {
    "times": "×", "cdot": "·", "le": "≤", "leq": "≤", "ge": "≥", "geq": "≥", "neq": "≠", "ne": "≠",
    "approx": "≈", "sim": "∼", "propto": "∝", "infty": "∞", "sum": "∑", "prod": "∏", "int": "∫",
    "to": "→", "rightarrow": "→", "leftarrow": "←", "Rightarrow": "⇒", "iff": "⇔", "mid": "∣",
    "in": "∈", "notin": "∉", "subset": "⊂", "cup": "∪", "cap": "∩", "forall": "∀", "exists": "∃",
    "neg": "¬", "land": "∧", "lor": "∨", "pm": "±", "partial": "∂", "nabla": "∇", "ldots": "…",
    "cdots": "⋯", "quad": "\u2003", "qquad": "\u2003\u2003", ",": "\u2009", ";": "\u2005", "!": "",
    "log": "log", "ln": "ln", "exp": "exp", "max": "max", "min": "min", "arg": "arg",
    "lbrace": "{", "rbrace": "}", "{": "{", "}": "}", "%": "%", "left": "", "right": "",
    "argmax": "argmax", "argmin": "argmin", "Pr": "Pr", "E": "𝔼", "P": "P",
}
ENSEMBLES = {"E": "𝔼", "R": "ℝ", "N": "ℕ", "Z": "ℤ", "Q": "ℚ", "P": "ℙ"}


def _groupe(s: str, i: int) -> tuple[str, int]:
    """Lit un argument {…} ou un caractère à partir de i ; renvoie (texte, fin)."""
    while i < len(s) and s[i] == " ":
        i += 1
    if i >= len(s):
        return "", i
    if s[i] == "{":
        prof, j = 1, i + 1
        while j < len(s) and prof:
            prof += {"{": 1, "}": -1}.get(s[j], 0)
            j += 1
        return s[i + 1 : j - 1], j
    if s[i] == "\\":
        m = re.match(r"\\([A-Za-z]+|.)", s[i:])
        return m.group(0), i + len(m.group(0))
    return s[i], i + 1


def convertir(tex: str) -> str:
    """Convertit un fragment LaTeX simple en HTML (déjà échappé)."""
    sortie, i = [], 0
    while i < len(tex):
        c = tex[i]
        if c == "\\":
            m = re.match(r"\\([A-Za-z]+|.)", tex[i:])
            nom = m.group(1)
            i += len(m.group(0))
            if nom in ("text", "mathrm", "operatorname", "textrm"):
                g, i = _groupe(tex, i)
                sortie.append(f'<span class="m-texte">{html.escape(g)}</span>')
            elif nom in ("mathbb",):
                g, i = _groupe(tex, i)
                sortie.append(ENSEMBLES.get(g, html.escape(g)))
            elif nom in ("mathbf", "boldsymbol"):
                g, i = _groupe(tex, i)
                sortie.append(f"<b>{convertir(g)}</b>")
            elif nom in ("frac", "dfrac", "tfrac"):
                a, i = _groupe(tex, i)
                b, i = _groupe(tex, i)
                sortie.append(f'<span class="m-frac"><span>{convertir(a)}</span><span>{convertir(b)}</span></span>')
            elif nom == "sqrt":
                g, i = _groupe(tex, i)
                sortie.append(f'√<span class="m-racine">{convertir(g)}</span>')
            elif nom in ("hat", "bar", "tilde"):
                g, i = _groupe(tex, i)
                acc = {"hat": "\u0302", "bar": "\u0304", "tilde": "\u0303"}[nom]
                sortie.append(convertir(g) + acc)
            elif nom in GREC:
                sortie.append(GREC[nom])
            elif nom in SYMBOLES:
                sortie.append(SYMBOLES[nom])
            else:
                sortie.append(html.escape(nom))
        elif c in "_^":
            g, i = _groupe(tex, i + 1)
            balise = "sub" if c == "_" else "sup"
            sortie.append(f"<{balise}>{convertir(g)}</{balise}>")
        elif c in "{}":
            i += 1
        else:
            sortie.append(html.escape(c))
            i += 1
    return "".join(sortie)


def rendre(contenu: str, options: dict) -> str:
    corps = convertir(contenu.strip())
    if options.get("display_mode"):
        return f'<div class="formule formule-tex">{corps}</div>\n'
    return f'<span class="math">{corps}</span>'
