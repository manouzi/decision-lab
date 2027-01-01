// Coûts irrécupérables : les dépenses passées décalent les deux options d'autant ; la décision n'en dépend pas.
import { el, curseur, barres, chiffres, blocHypotheses, fmt, pct } from "../commun.js";

export function bilan({ passe, restant, gain, proba }) {
  const continuerFutur = proba * gain - restant, arreterFutur = 0;
  return { continuerFutur, arreterFutur, continuerTotal: continuerFutur - passe, arreterTotal: -passe,
    decision: continuerFutur > arreterFutur ? "continuer" : "arrêter" };
}

export function monter(racine) {
  const p = { passe: 100, restant: 80, gain: 150, proba: 0.4 };
  let graph = null;
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const k = (v) => `${fmt(v, 0)} k€`;
  const c = [
    curseur({ libelle: "Déjà dépensé (irrécupérable)", min: 0, max: 500, pas: 10, valeur: p.passe, format: k, surChangement: (v) => { p.passe = v; maj(); } }),
    curseur({ libelle: "Coût restant pour finir", min: 0, max: 300, pas: 5, valeur: p.restant, format: k, surChangement: (v) => { p.restant = v; maj(); } }),
    curseur({ libelle: "Gain si le projet réussit", min: 0, max: 500, pas: 10, valeur: p.gain, format: k, surChangement: (v) => { p.gain = v; maj(); } }),
    curseur({ libelle: "Probabilité de réussite", min: 0, max: 1, pas: 0.05, valeur: p.proba, format: (v) => pct(v, 0), surChangement: (v) => { p.proba = v; maj(); } }),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, ...c.map((x) => x.noeud)), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Deux options : continuer (payer le coût restant, espérer le gain) ou arrêter (ne plus rien payer, ne rien gagner).",
      "On compare les espérances de gain ; neutralité au risque ; montants fictifs en milliers d'euros.",
      "Les dépenses passées ne se récupèrent pas : elles sont payées dans les deux options.",
    ], ["Dans la réalité, le passé apporte aussi de l'information (dérive des coûts) : elle doit modifier le coût restant ou la probabilité, pas s'ajouter au bilan."]));

  function maj() {
    const r = bilan(p);
    graph?.detruire();
    graph = barres(zoneG, [
      { libelle: "Continuer — à partir d'aujourd'hui", valeur: r.continuerFutur },
      { libelle: "Arrêter — à partir d'aujourd'hui", valeur: r.arreterFutur },
      { libelle: "Continuer — bilan total", valeur: r.continuerTotal },
      { libelle: "Arrêter — bilan total", valeur: r.arreterTotal },
    ], { unite: "k€ (espérance)", format: (v) => fmt(v, 0) });
    const seuil = p.gain > 0 ? p.restant / p.gain : Infinity;
    zoneC.replaceChildren(chiffres([
      { libelle: "Meilleure décision", valeur: r.decision, classe: r.decision === "arrêter" ? "mm-alerte" : "" },
      { libelle: "Écart entre les deux options", valeur: k(r.continuerFutur - r.arreterFutur), note: "identique depuis aujourd'hui et en bilan total" },
      { libelle: "Probabilité minimale pour continuer", valeur: seuil <= 1 ? pct(seuil, 0) : "aucune suffit", note: "ne dépend pas du montant déjà dépensé" },
    ]),
    el("p", { class: "mm-lecture" }, `Déplacer le curseur « déjà dépensé » fait baisser les deux bilans totaux de ${k(p.passe)} : l'écart entre les options, donc la décision, ne change pas.`));
  }
  maj();
  return () => graph?.detruire();
}
