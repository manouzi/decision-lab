// Boucles de rétroaction : correction vers un but avec délai de perception (la douche).
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, fmt } from "../commun.js";

const PAS = 60, BUT = 38, DEPART = 20;

export function simuler({ k, delai, r }) {
  const x = [DEPART];
  for (let t = 1; t <= PAS; t++) {
    const percu = x[Math.max(0, t - 1 - delai)];
    const suivant = x[t - 1] + k * (BUT - percu) + r * (x[t - 1] - DEPART);
    x.push(Math.max(-200, Math.min(400, suivant)));
  }
  return x;
}

export function diagnostiquer(x) {
  const ecarts = x.map((v) => v - BUT);
  const fin = ecarts.slice(-15);
  const ampFin = Math.max(...fin.map(Math.abs));
  const ampMilieu = Math.max(...ecarts.slice(20, 35).map(Math.abs));
  let changements = 0;
  for (let i = 1; i < ecarts.length; i++) if (Math.sign(ecarts[i]) !== Math.sign(ecarts[i - 1]) && ecarts[i] !== 0) changements++;
  if (ampFin > 60 && ampFin >= ampMilieu) return changements > 3 ? "oscillation croissante" : "emballement";
  if (ampFin < 0.5) return changements > 1 ? "oscillation amortie puis convergence" : "convergence sans dépassement";
  if (changements > 3) return ampFin > ampMilieu * 0.9 ? "oscillation entretenue" : "oscillation amortie";
  return "convergence lente";
}

export function monter(racine) {
  const p = { k: 0.3, delai: 2, r: 0 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c1 = curseur({ libelle: "Force de la correction", min: 0.05, max: 1, pas: 0.05, valeur: p.k, format: (v) => fmt(v, 2),
    aide: "Part de l'écart perçu corrigée à chaque pas.", surChangement: (v) => { p.k = v; maj(); } });
  const c2 = curseur({ libelle: "Délai de perception", min: 0, max: 8, pas: 1, valeur: p.delai, format: (v) => `${v} pas`, surChangement: (v) => { p.delai = v; maj(); } });
  const c3 = curseur({ libelle: "Boucle amplificatrice", min: 0, max: 0.15, pas: 0.01, valeur: p.r, format: (v) => fmt(v, 2),
    aide: "0 = absente. Sinon, l'écart au départ s'auto-renforce.", surChangement: (v) => { p.r = v; maj(); } });
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, c1.noeud, c2.noeud, c3.noeud), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      `Température(t+1) = température(t) + k × (but − température perçue) + r × (température(t) − ${DEPART}).`,
      "La température perçue est celle d'il y a « délai » pas : on réagit à une information périmée.",
      "Système discret, linéaire, sans bruit : la forme des comportements compte plus que les valeurs.",
    ]));
  const g = graphiqueLignes(zoneG, { xLibelle: "temps (pas)", yLibelle: "température (°C)", hauteur: 260 });
  function maj() {
    const x = simuler(p);
    g.maj([{ nom: "but", points: [[0, BUT], [PAS, BUT]], pointille: true, classe: "mm-neutre" },
      { nom: "température", points: x.map((v, i) => [i, v]) }], { yMin: 0, yMax: Math.min(120, Math.max(60, d3.max(x) * 1.05)) });
    zoneC.replaceChildren(chiffres([
      { libelle: "Comportement observé", valeur: diagnostiquer(x) },
      { libelle: "Température maximale", valeur: `${fmt(d3.max(x), 1)} °C`, note: `but : ${BUT} °C` },
    ]));
  }
  maj();
  return () => g.detruire();
}
