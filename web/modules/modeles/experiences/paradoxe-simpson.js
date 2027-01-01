// Paradoxe de Simpson : A meilleur dans chaque groupe, moins bon au total si sa clientèle est plus grave.
import { el, curseur, barres, chiffres, blocHypotheses, pct } from "../commun.js";

export function taux({ legerB, graveB, avantage, graveA, graveB_part }) {
  const legerA = Math.min(1, legerB + avantage), graveAt = Math.min(1, graveB + avantage);
  const totalA = (1 - graveA) * legerA + graveA * graveAt;
  const totalB = (1 - graveB_part) * legerB + graveB_part * graveB;
  return { legerA, graveAt, totalA, totalB, inversion: avantage > 0 && totalA < totalB };
}

export function monter(racine) {
  const p = { legerB: 0.85, graveB: 0.55, avantage: 0.05, graveA: 0.8, graveB_part: 0.2 };
  let graph = null;
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const f = (v) => pct(v, 0);
  const c = [
    curseur({ libelle: "Réussite de B, cas légers", min: 0.3, max: 0.95, pas: 0.01, valeur: p.legerB, format: f, surChangement: (v) => { p.legerB = v; maj(); } }),
    curseur({ libelle: "Réussite de B, cas graves", min: 0.05, max: 0.9, pas: 0.01, valeur: p.graveB, format: f, surChangement: (v) => { p.graveB = v; maj(); } }),
    curseur({ libelle: "Avantage de A dans chaque groupe", min: -0.1, max: 0.2, pas: 0.01, valeur: p.avantage, format: (v) => `${v >= 0 ? "+" : ""}${Math.round(100 * v)} points`, surChangement: (v) => { p.avantage = v; maj(); } }),
    curseur({ libelle: "Part de cas graves parmi les patients de A", min: 0, max: 1, pas: 0.05, valeur: p.graveA, format: f, surChangement: (v) => { p.graveA = v; maj(); } }),
    curseur({ libelle: "Part de cas graves parmi les patients de B", min: 0, max: 1, pas: 0.05, valeur: p.graveB_part, format: f, surChangement: (v) => { p.graveB_part = v; maj(); } }),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, ...c.map((x) => x.noeud)), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Deux groupes fictifs (cas légers, cas graves) ; les taux de réussite sont des proportions exactes, sans hasard d'échantillonnage.",
      "A a le même avantage (en points) sur B dans chacun des deux groupes.",
      "Le taux total est la moyenne des taux des groupes, pondérée par la composition de chaque traitement.",
    ], ["Ici la gravité cause à la fois le choix du traitement et la réussite : comparer groupe par groupe est donc la bonne lecture. Ce n'est pas vrai pour toute variable de regroupement."]));

  function maj() {
    const r = taux(p);
    graph?.detruire();
    graph = barres(zoneG, [
      { libelle: "Cas légers — A", valeur: 100 * r.legerA }, { libelle: "Cas légers — B", valeur: 100 * p.legerB },
      { libelle: "Cas graves — A", valeur: 100 * r.graveAt }, { libelle: "Cas graves — B", valeur: 100 * p.graveB },
      { libelle: "Total — A", valeur: 100 * r.totalA }, { libelle: "Total — B", valeur: 100 * r.totalB },
    ], { unite: "taux de réussite (%)", format: (v) => `${Math.round(v)} %`, max: 100 });
    const meilleur = (a, b) => (Math.abs(a - b) < 0.005 ? "égalité" : a > b ? "A" : "B");
    zoneC.replaceChildren(chiffres([
      { libelle: "Meilleur dans chaque groupe", valeur: meilleur(r.legerA, p.legerB) },
      { libelle: "Meilleur au total", valeur: meilleur(r.totalA, r.totalB), classe: r.inversion ? "mm-alerte" : "" },
      { libelle: "Écart de composition (part de cas graves A − B)", valeur: `${Math.round(100 * (p.graveA - p.graveB_part))} points` },
    ]),
    el("p", { class: "mm-lecture" }, r.inversion
      ? "Inversion : A est meilleur dans chaque groupe, mais il soigne surtout des cas graves, ce qui tire son total vers le bas."
      : "Pas d'inversion ici. Pour en créer une, donnez à A beaucoup plus de cas graves qu'à B."));
  }
  maj();
  return () => graph?.detruire();
}
