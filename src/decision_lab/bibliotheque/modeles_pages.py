"""Pages du chapitre 06 produites à partir des contenus des modèles mentaux
(`contenus/modeles/*.yaml`) : une seule source pour l'application et la bibliothèque.
Chaque modèle devient une page à trois niveaux, lisible hors ligne."""

from __future__ import annotations

from pathlib import Path

import yaml


def _liste(items) -> str:
    return "\n".join(f"- {x}" for x in items or [])


def _indenter_bloc(texte: str) -> str:
    # Un titre Markdown de niveau 1 ou 2 dans une rubrique casserait la hiérarchie de la page.
    return str(texte or "").replace("\n## ", "\n#### ").strip()


def page_markdown(m: dict, titres: dict[str, str]) -> tuple[dict, str]:
    meta = {
        "titre": m.get("titre", m["id"]),
        "resume": m.get("accroche", ""),
        "duree": 15,
        "ordre": (10 if m.get("vedette") else 100) + sorted(titres).index(m["id"]),
        "auteur": "pédagogie",
    }
    exp = m.get("experience") or {}
    associes = []
    for a in m.get("associes") or []:
        a = a if isinstance(a, dict) else {"id": a, "relation": ""}
        if a["id"] in titres:
            rel = f" — {a['relation']}" if a.get("relation") else ""
            associes.append(f"[{titres[a['id']]}]({a['id']}.md){rel}")
    sources = "; ".join(f"@{k}" for k in m.get("sources") or [])
    corps = f"""
:::: directeur
{_indenter_bloc(m.get('introduction'))}

**Au travail.** {_indenter_bloc(m.get('exemple_professionnel'))}
::::

:::: apprenant
## Comment cela fonctionne

{_indenter_bloc(m.get('explication'))}

### Au quotidien

{_indenter_bloc(m.get('exemple_quotidien'))}

::: experience app:/modeles/{m['id']} {exp.get('titre', 'Expérience interactive')}
{_indenter_bloc(exp.get('consigne', ''))}
:::

::: exercice
{_indenter_bloc(m.get('exercice'))}
:::

::: correction
{_indenter_bloc(m.get('correction'))}
:::
::::

:::: expert
## Limites

{_liste(m.get('limites'))}

## Concepts associés

{_liste(associes)}
{f'''
Sources principales : [{sources}].''' if sources else ''}
::::
"""
    return meta, corps


def charger(dossier: Path) -> list[tuple[str, dict, str]]:
    if not dossier.is_dir():
        return []
    modeles = {}
    for f in sorted(dossier.glob("*.yaml")):
        if f.name.startswith("_"):
            continue
        m = yaml.safe_load(f.read_text(encoding="utf-8")) or {}
        m.setdefault("id", f.stem)
        modeles[m["id"]] = m
    titres = {k: v.get("titre", k) for k, v in modeles.items()}
    return [(mid, *page_markdown(m, titres)) for mid, m in modeles.items()]
