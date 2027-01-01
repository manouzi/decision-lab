// Externalités : le producteur ignore le dommage causé aux tiers ; une taxe par unité peut corriger.
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, fmt } from "../commun.js";

// Coût d'une unité de plus pour le producteur : 20 + 2q (unités fictives).
export function resultats({ prix, dommage, taxe }) {
  const q = Math.max(0, (prix - 20 - taxe) / 2);       // profit maximal : prix = coût marginal + taxe
  const qSocial = Math.max(0, (prix - 20 - dommage) / 2);
  const bien = (x) => (prix - 20 - dommage) * x - x * x; // surplus social : ventes − coûts − dommages
  return { q, qSocial, bienEtre: bien(q), bienEtreMax: bien(qSocial), dommageTotal: dommage * q, recette: taxe * q,
    profit: (prix - 20 - taxe) * q - q * q, bien };
}

export function monter(racine) {
  const p = { prix: 60, dommage: 12, taxe: 0 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const e = (v) => `${fmt(v, 0)} €`;
  const c = [
    curseur({ libelle: "Prix de vente d'une unité", min: 30, max: 100, pas: 1, valeur: p.prix, format: e, surChangement: (v) => { p.prix = v; maj(); } }),
    curseur({ libelle: "Dommage causé aux tiers par unité", min: 0, max: 40, pas: 1, valeur: p.dommage, format: e,
      aide: "Bruit, pollution : un coût que le producteur ne paie pas.", surChangement: (v) => { p.dommage = v; maj(); } }),
    curseur({ libelle: "Taxe par unité", min: 0, max: 40, pas: 1, valeur: p.taxe, format: e, surChangement: (v) => { p.taxe = v; maj(); } }),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, ...c.map((x) => x.noeud)), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Le producteur vend à prix fixe ; chaque unité de plus lui coûte 20 + 2q ; il choisit la quantité qui maximise son profit après taxe.",
      "Chaque unité cause aux tiers un dommage constant et connu ; la recette de la taxe est un simple transfert, comptée dans le bien-être collectif.",
      "Bien-être collectif = ventes − coûts de production − dommages. Tous les montants sont fictifs.",
    ], ["Dans la réalité, le dommage est incertain et inégalement réparti ; choisir la taxe « juste » est la partie difficile."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "taxe par unité (€)", yLibelle: "€", hauteur: 260 });

  function maj() {
    const xs = d3.range(0, 40.001, 1), res = xs.map((t) => resultats({ ...p, taxe: t }));
    g.maj([
      { nom: "bien-être collectif", points: xs.map((t, i) => [t, res[i].bienEtre]) },
      { nom: "profit du producteur", points: xs.map((t, i) => [t, res[i].profit]) },
      { nom: "dommage subi par les tiers", points: xs.map((t, i) => [t, res[i].dommageTotal]), pointille: true },
    ], { marques: [{ x: p.taxe, libelle: "taxe actuelle" }, { x: p.dommage, libelle: "taxe = dommage", decalage: 14 }] });
    const r = resultats(p), perte = r.bienEtreMax - r.bienEtre;
    zoneC.replaceChildren(chiffres([
      { libelle: "Quantité choisie par le producteur", valeur: fmt(r.q, 1), note: `optimum collectif : ${fmt(r.qSocial, 1)}` },
      { libelle: "Perte pour la collectivité", valeur: e(perte), classe: perte > 1 ? "mm-alerte" : "" },
      { libelle: "Recette de la taxe", valeur: e(r.recette), note: `dommage total subi : ${e(r.dommageTotal)}` },
    ]),
    el("p", { class: "mm-lecture" }, Math.abs(p.taxe - p.dommage) < 0.5
      ? "La taxe égale le dommage : le producteur « voit » désormais tout le coût, et son choix rejoint l'optimum collectif."
      : p.taxe < p.dommage ? "Taxe trop faible : le producteur produit plus que l'optimum, car une partie du coût retombe sur les tiers."
        : "Taxe trop forte : la production descend sous l'optimum ; on perd des unités qui valaient plus qu'elles ne coûtaient à tous."));
  }
  maj();
  return () => g.detruire();
}
