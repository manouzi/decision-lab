// Effets de réseau : valeur par utilisateur selon la taille du réseau, et masse critique.
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, fmt } from "../commun.js";

const NMAX = 1000;
// Valeur tirée du réseau par un membre quand il y a n membres (k = valeur d'une connexion utile).
export const HYPOTHESES = {
  paires: { nom: "chaque paire compte (n²)", parMembre: (n, k) => k * Math.max(0, n - 1) },
  nlogn: { nom: "croissance en n log n", parMembre: (n, k) => 10 * k * Math.log(Math.max(1, n)) },
  aucune: { nom: "sans effet de réseau", parMembre: (n, k) => 40 * k },
};

/** Plus petite taille où la valeur par membre dépasse le coût d'usage (null si jamais sur 1..NMAX). */
export function masseCritique(h, k, cout) {
  for (let n = 1; n <= NMAX; n++) if (HYPOTHESES[h].parMembre(n, k) >= cout) return n;
  return null;
}

export function monter(racine) {
  const p = { k: 0.1, cout: 20, n: 300 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c = [
    curseur({ libelle: "Valeur d'une connexion utile", min: 0.02, max: 0.5, pas: 0.01, valeur: p.k, format: (v) => fmt(v, 2),
      aide: "Unités fictives ; même échelle que le coût d'usage.", surChangement: (v) => { p.k = v; maj(); } }),
    curseur({ libelle: "Coût d'usage par membre", min: 1, max: 60, pas: 1, valeur: p.cout, format: (v) => fmt(v, 0),
      aide: "Temps, abonnement, effort d'apprentissage.", surChangement: (v) => { p.cout = v; maj(); } }),
    curseur({ libelle: "Taille actuelle du réseau", min: 1, max: NMAX, pas: 1, valeur: p.n, format: (v) => `${fmt(v, 0)} membres`, surChangement: (v) => { p.n = v; maj(); } }),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, ...c.map((x) => x.noeud)), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Chaque membre tire du réseau une valeur qui dépend seulement du nombre de membres, selon trois hypothèses : k par autre membre (n²), 10·k·ln n (n log n), ou une valeur fixe 40·k (pas d'effet de réseau).",
      "Un membre reste si cette valeur dépasse son coût d'usage ; tous les membres sont identiques.",
      "Toutes les valeurs sont fictives ; les formes de croissance sont des hypothèses de modélisation, pas des lois mesurées.",
    ], ["Dans la réalité, les membres n'ont pas tous la même valeur les uns pour les autres, et la densité locale compte plus que la taille totale."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "nombre de membres", yLibelle: "valeur par membre", hauteur: 260 });

  function maj() {
    const xs = d3.range(1, NMAX + 1, 10);
    const series = Object.entries(HYPOTHESES).map(([, h]) => ({ nom: h.nom, points: xs.map((n) => [n, h.parMembre(n, p.k)]) }));
    series.push({ nom: "coût d'usage", points: [[1, p.cout], [NMAX, p.cout]], pointille: true, classe: "mm-neutre" });
    const ymax = Math.max(p.cout * 2.5, 50);
    g.maj(series.map((s) => ({ ...s, points: s.points.filter(([, y]) => y <= ymax) })), // coupe ce qui sort du cadre
      { yMin: 0, yMax: ymax, marques: [{ x: p.n, libelle: "taille actuelle" }] });
    const mc = (h) => { const m = masseCritique(h, p.k, p.cout); return m === null ? `> ${fmt(NMAX, 0)}` : fmt(m, 0); };
    const v = HYPOTHESES.paires.parMembre(p.n, p.k);
    zoneC.replaceChildren(chiffres([
      { libelle: "Masse critique (n²)", valeur: `${mc("paires")} membres` },
      { libelle: "Masse critique (n log n)", valeur: `${mc("nlogn")} membres` },
      { libelle: "Sans effet de réseau", valeur: HYPOTHESES.aucune.parMembre(1, p.k) >= p.cout ? "intéressant dès le 1er membre" : "jamais intéressant" },
      { libelle: `À ${fmt(p.n, 0)} membres (n²), valeur − coût`, valeur: fmt(v - p.cout, 1), classe: v < p.cout ? "mm-alerte" : "" },
    ]),
    el("p", { class: "mm-lecture" }, v < p.cout
      ? "Sous la masse critique, chaque membre gagne à partir : le réseau tend à se vider, même si un grand réseau serait utile à tous."
      : "Au-delà de la masse critique, rester est intéressant, et chaque arrivée rend le réseau plus utile aux autres : la dynamique s'entretient."));
  }
  maj();
  return () => g.detruire();
}
