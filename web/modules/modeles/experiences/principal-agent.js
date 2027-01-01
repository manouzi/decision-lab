// Principal-agent : contrat linéaire (fixe + part du résultat), effort non observable, résultat bruité.
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, fmt, pct } from "../commun.js";

const FIXE = 0.1;

/** Agent : effort e coûte e²/2, résultat = e + bruit ; il touche FIXE + b·résultat et n'aime pas le risque. */
export function gains(b, r, sigma) {
  const effort = b;                                   // maximise b·e − e²/2
  const primeRisque = (r * b * b * sigma * sigma) / 2; // coût du risque supporté par l'agent
  const agent = FIXE + b * effort - (effort * effort) / 2 - primeRisque;
  const principal = effort - FIXE - b * effort;
  return { effort, primeRisque, agent, principal, total: agent + principal };
}
export const partOptimale = (r, sigma) => 1 / (1 + r * sigma * sigma);

export function monter(racine) {
  const p = { b: 0.5, r: 2, sigma: 0.7 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c = [
    curseur({ libelle: "Part du résultat versée à l'agent", min: 0, max: 1, pas: 0.01, valeur: p.b, format: (v) => pct(v, 0), surChangement: (v) => { p.b = v; maj(); } }),
    curseur({ libelle: "Bruit de la mesure du résultat", min: 0, max: 1.5, pas: 0.05, valeur: p.sigma, format: (v) => fmt(v, 2),
      aide: "Part du résultat due au hasard ; une meilleure surveillance la réduit.", surChangement: (v) => { p.sigma = v; maj(); } }),
    curseur({ libelle: "Aversion de l'agent au risque", min: 0, max: 5, pas: 0.1, valeur: p.r, format: (v) => fmt(v, 1), surChangement: (v) => { p.r = v; maj(); } }),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, ...c.map((x) => x.noeud)), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Modèle linéaire de manuel : résultat = effort + hasard ; l'effort coûte effort²/2 à l'agent ; le principal ne voit que le résultat.",
      "L'agent reçoit un fixe (0,1) plus une part du résultat ; il choisit l'effort qui maximise son gain, diminué d'une prime de risque proportionnelle à son aversion et à la variance de sa rémunération.",
      "Le principal est neutre au risque. Unités fictives.",
    ], ["Aucune motivation intrinsèque, une seule tâche, préférences connues : c'est un schéma pour voir l'arbitrage incitation-risque, pas un calcul de prime réelle."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "part variable (%)", yLibelle: "gain", hauteur: 260 });

  function maj() {
    const xs = d3.range(0, 1.0001, 0.02), res = xs.map((b) => gains(b, p.r, p.sigma));
    const bOpt = partOptimale(p.r, p.sigma);
    g.maj([
      { nom: "gain du principal", points: xs.map((b, i) => [100 * b, res[i].principal]) },
      { nom: "gain de l'agent (équivalent certain)", points: xs.map((b, i) => [100 * b, res[i].agent]) },
      { nom: "total", points: xs.map((b, i) => [100 * b, res[i].total]), pointille: true },
    ], { marques: [{ x: 100 * p.b, libelle: "contrat actuel" }, { x: 100 * bOpt, libelle: "meilleur total", decalage: 14 }] });
    const r = gains(p.b, p.r, p.sigma), o = gains(bOpt, p.r, p.sigma);
    zoneC.replaceChildren(chiffres([
      { libelle: "Effort de l'agent", valeur: fmt(r.effort, 2), note: "effort maximal utile : 1" },
      { libelle: "Coût du risque porté par l'agent", valeur: fmt(r.primeRisque, 3) },
      { libelle: "Total (principal + agent)", valeur: fmt(r.total, 3), note: `meilleur possible : ${fmt(o.total, 3)} avec ${pct(bOpt, 0)} de part variable`, classe: o.total - r.total > 0.01 ? "mm-alerte" : "" },
    ]),
    el("p", { class: "mm-lecture" }, p.b > bOpt + 0.03
      ? "La prime est trop forte pour ce niveau de bruit : l'agent travaille plus, mais le risque qu'on lui fait porter coûte davantage que l'effort gagné."
      : p.b < bOpt - 0.03 ? "La prime est trop faible : l'effort manque, alors que l'agent accepterait un peu plus de risque."
        : "Bon compromis entre incitation et assurance. Augmentez le bruit : le compromis se déplace vers moins de part variable."));
  }
  maj();
  return () => g.detruire();
}
