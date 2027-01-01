// Émergence : grille de Schelling (1978), deux groupes, déménagements selon une exigence modérée.
import { el, curseur, chiffres, blocHypotheses, blocGraine, aleatoire, pct } from "../commun.js";

const COTE = 30, VIDE = 0.1, TOURS = 80;
const COULEURS = ["var(--mm-trait)", "var(--mm-accent)", "var(--mm-accent-2)"];

function voisins(grille, i) {
  const x = i % COTE, y = Math.floor(i / COTE);
  let memes = 0, total = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const v = grille[((y + dy + COTE) % COTE) * COTE + ((x + dx + COTE) % COTE)];
    if (v) { total++; if (v === grille[i]) memes++; }
  }
  return { memes, total };
}

export function partSemblables(grille) {
  const parts = [];
  grille.forEach((v, i) => { if (v) { const n = voisins(grille, i); if (n.total) parts.push(n.memes / n.total); } });
  return d3.mean(parts) || 0;
}

export function simuler(exigence, graine) {
  const alea = aleatoire(graine);
  const grille = d3.range(COTE * COTE).map(() => (alea() < VIDE ? 0 : alea() < 0.5 ? 1 : 2));
  const depart = partSemblables(grille);
  let tours = 0, mecontents = 0;
  for (; tours < TOURS; tours++) {
    const insatisfaits = grille.map((v, i) => i).filter((i) => {
      if (!grille[i]) return false;
      const n = voisins(grille, i);
      return n.total > 0 && n.memes / n.total < exigence;
    });
    mecontents = insatisfaits.length;
    if (!mecontents) break;
    const vides = grille.reduce((acc, v, j) => (v ? acc : (acc.push(j), acc)), []);
    for (const i of insatisfaits) { // chacun part vers une case vide tirée au hasard
      const k = Math.floor(alea() * vides.length), j = vides[k];
      grille[j] = grille[i]; grille[i] = 0; vides[k] = i;
    }
  }
  return { grille, depart, arrivee: partSemblables(grille), tours, mecontents };
}

export function monter(racine) {
  const p = { exigence: 0.34, graine: 1978 };
  const taille = 12;
  const zoneG = el("div", { class: "mm-zone-graphique" });
  const svg = d3.select(zoneG).append("svg")
    .attr("viewBox", `0 0 ${COTE * taille} ${COTE * taille}`).attr("class", "mm-graphique").attr("role", "img").attr("aria-label", "grille de Schelling");
  const zoneC = el("div"), zoneGraine = el("div");
  const c1 = curseur({ libelle: "Exigence de chacun", min: 0, max: 0.8, pas: 0.01, valeur: p.exigence, format: (v) => `au moins ${pct(v, 0)} de voisins semblables`,
    surChangement: (v) => { p.exigence = v; maj(); } });
  zoneGraine.append(blocGraine(p.graine, (g) => { p.graine = g; maj(); }));
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, c1.noeud, zoneGraine), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      `Grille de ${COTE} × ${COTE} (bords reliés), deux groupes de même taille, ${pct(VIDE, 0)} de cases vides, placement initial au hasard (graine affichée).`,
      "À chaque tour, chaque habitant insatisfait (part de voisins semblables sous l'exigence) part vers une case vide tirée au hasard.",
      `Arrêt quand tout le monde est satisfait, ou après ${TOURS} tours.`,
    ], ["Démonstration de possibilité : le modèle montre que des préférences modérées peuvent suffire, il n'explique pas une ville réelle (prix, institutions, discriminations)."]));

  function maj() {
    const r = simuler(p.exigence, p.graine);
    svg.selectAll("rect").data(r.grille).join("rect")
      .attr("x", (d, i) => (i % COTE) * taille).attr("y", (d, i) => Math.floor(i / COTE) * taille)
      .attr("width", taille - 1).attr("height", taille - 1).attr("rx", 2).style("fill", (d) => COULEURS[d]);
    zoneC.replaceChildren(chiffres([
      { libelle: "Exigence individuelle", valeur: pct(p.exigence, 0) },
      { libelle: "Voisins semblables, au départ", valeur: pct(r.depart, 0) },
      { libelle: "Voisins semblables, à l'arrivée", valeur: pct(r.arrivee, 0), classe: r.arrivee - p.exigence > 0.25 ? "mm-fort" : "" },
    ]),
    el("p", { class: "mm-lecture" }, r.mecontents
      ? `Après ${TOURS} tours, ${r.mecontents} habitants restent insatisfaits : avec une exigence aussi forte, le système ne trouve pas d'état stable.`
      : `Tout le monde est satisfait après ${r.tours} tour${r.tours > 1 ? "s" : ""}. Comparez la part finale de voisins semblables à l'exigence de chacun : le motif collectif est bien plus tranché que les préférences.`));
  }
  maj();
  return () => svg.remove();
}
