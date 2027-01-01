// Erreur de planification : somme de durées log-normales (médiane 5 j chacune), avec un risque commun.
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, blocGraine, aleatoire, fmt, pct } from "../commun.js";

const MEDIANE = 5, TIRAGES = 2000;

export function simuler({ taches, sigma, commun, graine }) {
  const rng = aleatoire(graine);
  const a = Math.sqrt(commun), b = Math.sqrt(1 - commun);
  const totaux = d3.range(TIRAGES).map(() => {
    const z0 = rng.normale();
    let t = 0;
    for (let i = 0; i < taches; i++) t += MEDIANE * Math.exp(sigma * (a * z0 + b * rng.normale()));
    return t;
  }).sort(d3.ascending);
  return totaux;
}

export function monter(racine) {
  const p = { taches: 10, sigma: 0.5, commun: 0.2, marge: 0, graine: 1994 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c = [
    curseur({ libelle: "Nombre de tâches", min: 1, max: 20, pas: 1, valeur: p.taches, format: (v) => fmt(v, 0), surChangement: (v) => { p.taches = v; maj(); } }),
    curseur({ libelle: "Incertitude de chaque tâche", min: 0.1, max: 1, pas: 0.05, valeur: p.sigma, format: (v) => fmt(v, 2),
      aide: "Écart-type du logarithme de la durée : plus il est grand, plus la queue à droite est longue.", surChangement: (v) => { p.sigma = v; maj(); } }),
    curseur({ libelle: "Part de risque commun", min: 0, max: 0.9, pas: 0.05, valeur: p.commun, format: (v) => pct(v, 0),
      aide: "Aléas partagés par toutes les tâches (même équipe, même fournisseur).", surChangement: (v) => { p.commun = v; maj(); } }),
    curseur({ libelle: "Marge ajoutée à l'échéance", min: 0, max: 1, pas: 0.05, valeur: p.marge, format: (v) => `+${pct(v, 0)}`, surChangement: (v) => { p.marge = v; maj(); } }),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, ...c.map((x) => x.noeud), blocGraine(p.graine, (g) => { p.graine = g; maj(); })), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Chaque tâche dure 5 jours « en général » (médiane), selon une loi log-normale : elle peut beaucoup déborder, peu raccourcir.",
      "Les tâches s'enchaînent (pas de parallélisme) ; une part des aléas est commune à toutes les tâches.",
      "Échéance = somme des médianes × (1 + marge). 2 000 projets fictifs simulés (graine affichée).",
    ], ["Les paramètres sont illustratifs ; pour un vrai projet, ils viennent des durées observées sur des projets comparables (classe de référence)."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "durée totale (jours)", yLibelle: "probabilité d'avoir fini", hauteur: 260 });

  function maj() {
    const totaux = simuler(p), somme = p.taches * MEDIANE, echeance = somme * (1 + p.marge);
    const xmax = d3.quantile(totaux, 0.99);
    const pts = d3.range(0, 101).map((i) => { const x = (xmax * i) / 100; return [x, d3.bisectRight(totaux, x) / TIRAGES]; });
    g.maj([{ nom: "probabilité d'avoir fini avant cette durée", points: pts }],
      { yMin: 0, yMax: 1, marques: [{ x: somme, libelle: "somme des estimations" }, { x: echeance, libelle: "échéance", decalage: 14 }] });
    const tenir = d3.bisectRight(totaux, echeance) / TIRAGES;
    zoneC.replaceChildren(chiffres([
      { libelle: "Probabilité de tenir l'échéance", valeur: pct(tenir, 0), classe: tenir < 0.5 ? "mm-alerte" : "" },
      { libelle: "Durée médiane du projet", valeur: `${fmt(d3.quantile(totaux, 0.5), 0)} j`, note: `somme des estimations : ${fmt(somme, 0)} j` },
      { libelle: "Durée tenue 8 fois sur 10", valeur: `${fmt(d3.quantile(totaux, 0.8), 0)} j` },
    ]),
    el("p", { class: "mm-lecture" }, "Chaque tâche a une chance sur deux de durer plus de 5 jours, mais ses dépassements sont plus grands que ses avances : la somme des estimations est presque toujours trop courte."));
  }
  maj();
  return () => g.detruire();
}
