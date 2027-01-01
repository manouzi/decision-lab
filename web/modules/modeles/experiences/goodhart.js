// Loi de Goodhart : des agents répartissent leur effort entre qualité réelle et « soin » de l'indicateur.
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, blocGraine, aleatoire, fmt, pct } from "../commun.js";

// Part d'effort détournée g* = bornée((w·(γ−1) − m − w2 − a·P) / c) ; maximise une utilité quadratique.
export function equilibre({ prime, second, audit, graine, n = 100 }) {
  const rng = aleatoire(graine);
  const m = 0.3, P = 2, c = 1;
  let M = 0, V = 0, joueurs = 0;
  for (let i = 0; i < n; i++) {
    const gamma = Math.exp(rng.normale(Math.log(1.6), 0.5)); // efficacité de la manipulation
    const g = Math.max(0, Math.min(1, (prime * (gamma - 1) - m - second * prime - audit * P) / c));
    const q = 1 - g;
    M += q + g * gamma; V += q; if (g > 0.05) joueurs++;
  }
  return { mesure: M / n, reel: V / n, joueurs: joueurs / n };
}

export function monter(racine) {
  const p = { prime: 1, second: 0, audit: 0, graine: 7 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const s = [
    curseur({ libelle: "Prime liée à l'indicateur", min: 0, max: 4, pas: 0.1, valeur: p.prime, format: (v) => fmt(v, 1), surChangement: (v) => { p.prime = v; maj(); } }),
    curseur({ libelle: "Parade : second indicateur de qualité", min: 0, max: 1, pas: 0.05, valeur: p.second, format: (v) => pct(v, 0), aide: "Part de la prime versée sur une mesure directe de la qualité.", surChangement: (v) => { p.second = v; maj(); } }),
    curseur({ libelle: "Parade : probabilité d'audit", min: 0, max: 0.5, pas: 0.05, valeur: p.audit, format: (v) => pct(v, 0), surChangement: (v) => { p.audit = v; maj(); } }),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, ...s.map((x) => x.noeud), blocGraine(p.graine, (g) => { p.graine = g; maj(); })), el("div", {}, zoneG, zoneC)),
    blocHypotheses(["Chaque agent a une unité d'effort, partagée entre qualité réelle et manipulation de l'indicateur.",
      "L'indicateur compte la qualité, plus la manipulation multipliée par une efficacité propre à chacun (souvent > 1 : manipuler est plus « rentable »).",
      "Les agents tiennent aussi un peu à la qualité réelle (motivation intrinsèque) et redoutent l'audit ; ils maximisent leur intérêt.",
      "Cent agents fictifs ; efficacités tirées au hasard (graine affichée)."],
    ["Un modèle jouet : il montre pourquoi l'indicateur et la réalité peuvent diverger, pas de combien dans une organisation réelle."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "prime liée à l'indicateur", yLibelle: "niveau moyen", hauteur: 260 });
  function maj() {
    const xs = d3.range(0, 4.001, 0.1);
    const res = xs.map((w) => equilibre({ ...p, prime: w }));
    g.maj([{ nom: "indicateur mesuré", points: xs.map((w, i) => [w, res[i].mesure]) },
      { nom: "qualité réelle", points: xs.map((w, i) => [w, res[i].reel]) }], { yMin: 0, marques: [{ x: p.prime, libelle: "prime actuelle" }] });
    const r = equilibre(p), r0 = equilibre({ ...p, prime: 0 });
    zoneC.replaceChildren(chiffres([
      { libelle: "Indicateur", valeur: fmt(r.mesure, 2), note: `sans prime : ${fmt(r0.mesure, 2)}` },
      { libelle: "Qualité réelle", valeur: fmt(r.reel, 2), note: `sans prime : ${fmt(r0.reel, 2)}`, classe: r.reel < r0.reel - 0.01 ? "mm-alerte" : "" },
      { libelle: "Agents qui soignent l'indicateur", valeur: pct(r.joueurs, 0) },
    ]));
  }
  maj();
  return () => g.detruire();
}
