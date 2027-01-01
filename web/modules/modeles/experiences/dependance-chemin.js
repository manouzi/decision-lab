// Dépendance au chemin : adoption de deux options avec rendements croissants (esprit d'Arthur, 1989).
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, blocGraine, aleatoire, fmt, pct } from "../commun.js";

const HISTOIRES = 8;

export function simuler({ gamma, adopteurs, graine }) {
  const alea = aleatoire(graine);
  return d3.range(HISTOIRES).map(() => {
    let a = 1, b = 1;
    const pts = [[2, 0.5]];
    for (let n = 3; n <= adopteurs + 2; n++) {
      const sa = a / (a + b);
      const pa = Math.pow(sa, gamma) / (Math.pow(sa, gamma) + Math.pow(1 - sa, gamma));
      if (alea() < pa) a++; else b++;
      if (n % 5 === 0 || n === adopteurs + 2) pts.push([n, a / (a + b)]);
    }
    return pts;
  });
}

export function monter(racine) {
  const p = { gamma: 2, adopteurs: 500, graine: 1989 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div"), zoneGraine = el("div");
  const c1 = curseur({ libelle: "Rendements croissants", min: 0.5, max: 3, pas: 0.1, valeur: p.gamma, format: (v) => fmt(v, 1),
    aide: "1 = on choisit en proportion des parts ; > 1 = l'option en tête attire plus que sa part ; < 1 = l'option en retard est favorisée.",
    surChangement: (v) => { p.gamma = v; maj(); } });
  const c2 = curseur({ libelle: "Nombre d'adopteurs", min: 50, max: 2000, pas: 50, valeur: p.adopteurs, format: (v) => `${v}`,
    surChangement: (v) => { p.adopteurs = v; maj(); } });
  zoneGraine.append(blocGraine(p.graine, (g) => { p.graine = g; maj(); }));
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, c1.noeud, c2.noeud, zoneGraine), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Au départ, A et B ont chacune un adoptant : elles sont strictement équivalentes.",
      "Chaque nouvel adoptant choisit A avec la probabilité sᵞ / (sᵞ + (1 − s)ᵞ), où s est la part actuelle de A et γ l'intensité des rendements croissants.",
      "Les huit histoires suivent exactement les mêmes règles ; seul le hasard des premiers choix diffère (graine affichée).",
    ], ["Modèle jouet : aucune différence de qualité, pas de coûts de changement explicites, paramètres illustratifs."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "nombre d'adopteurs", yLibelle: "part de A", hauteur: 260 });

  function maj() {
    const histoires = simuler(p);
    g.maj(histoires.map((pts, i) => ({ nom: i === 0 ? "une histoire (parmi huit)" : "", points: pts })), { yMin: 0, yMax: 1, xMin: 0 });
    const finales = histoires.map((pts) => pts[pts.length - 1][1]);
    const verrouA = finales.filter((s) => s > 0.9).length, verrouB = finales.filter((s) => s < 0.1).length;
    zoneC.replaceChildren(chiffres([
      { libelle: "Histoires verrouillées sur A (> 90 %)", valeur: `${verrouA} sur ${HISTOIRES}` },
      { libelle: "Histoires verrouillées sur B (> 90 %)", valeur: `${verrouB} sur ${HISTOIRES}` },
      { libelle: "Écart entre la plus haute et la plus basse part finale de A", valeur: pct(d3.max(finales) - d3.min(finales), 0),
        classe: d3.max(finales) - d3.min(finales) > 0.5 ? "mm-alerte" : "" },
    ]),
    el("p", { class: "mm-lecture" }, p.gamma > 1.2
      ? "Avec des rendements croissants, chaque histoire se verrouille tôt sur une option, mais pas toujours la même : l'issue dépend des premiers hasards."
      : p.gamma < 0.9 ? "Quand l'option en retard est favorisée, les histoires reviennent vers un partage équilibré : pas de verrouillage."
        : "En choix proportionnel, les parts se figent peu à peu à des niveaux très différents d'une histoire à l'autre : l'histoire compte, même sans rendements croissants forts."));
  }
  maj();
  return () => g.detruire();
}
