// Croissance exponentielle : l'étang aux nénuphars, puis la règle de 70.
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, fmt, pct } from "../commun.js";

const JOURS = 30;

export function monter(racine) {
  let jour = 20, log = false, taux = 7;
  const etang = el("div", { class: "mm-etang" }, el("div", { class: "mm-etang-nenuphars" }));
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div"), zoneR = el("div");
  const cJ = curseur({ libelle: "Jour", min: 0, max: JOURS, pas: 1, valeur: jour, format: (v) => `jour ${v}`, surChangement: (v) => { jour = v; maj(); } });
  const bLog = el("label", { class: "mm-case" }, el("input", { type: "checkbox", onchange: (e) => { log = e.target.checked; maj(); } }), " échelle logarithmique");
  const cT = curseur({ libelle: "Taux de croissance par période", min: 1, max: 30, pas: 0.5, valeur: taux, format: (v) => `${fmt(v, 1)} %`, surChangement: (v) => { taux = v; majTaux(); } });
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, cJ.noeud, bLog, etang), el("div", {}, zoneG, zoneC)),
    el("h4", { class: "mm-sous-titre" }, "La règle de 70"),
    el("div", { class: "mm-experience-grille" }, el("div", { class: "mm-commandes" }, cT.noeud), zoneR),
    blocHypotheses(["Doublement chaque jour, sans limite jusqu'au jour 30 : aucune croissance réelle ne dure ainsi.",
      "Temps de doublement exact : ln 2 / ln(1 + taux) ; règle de 70 : 70 / taux (en %)."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "jour", yLibelle: "part de l'étang couverte (%)", hauteur: 240 });
  function maj() {
    const part = Math.pow(2, jour - JOURS);
    etang.firstChild.style.transform = `scale(${Math.sqrt(part)})`;
    const pts = d3.range(0, JOURS + 1).map((j) => [j, 100 * Math.pow(2, j - JOURS)]);
    g.maj([{ nom: "couverture", points: pts }], log ? { log: true, yMin: 1e-7, yMax: 100, marques: [{ x: jour, libelle: `jour ${jour}` }] } : { yMin: 0, yMax: 100, marques: [{ x: jour, libelle: `jour ${jour}` }] });
    zoneC.replaceChildren(chiffres([
      { libelle: `Couverture au jour ${jour}`, valeur: part < 1e-4 ? `${fmt(part * 100, 6)} %` : pct(part, part < 0.01 ? 3 : 1) },
      { libelle: "Jours restants avant l'étang plein", valeur: `${JOURS - jour}` },
    ]));
  }
  function majTaux() {
    const exact = Math.log(2) / Math.log(1 + taux / 100), regle = 70 / taux;
    zoneR.replaceChildren(chiffres([
      { libelle: "Doublement exact", valeur: `${fmt(exact, 1)} périodes` },
      { libelle: "Règle de 70", valeur: `${fmt(regle, 1)} périodes`, note: `écart : ${pct(Math.abs(regle - exact) / exact, 1)}` },
      { libelle: "Multiplication en 10 périodes", valeur: `× ${fmt(Math.pow(1 + taux / 100, 10), 2)}` },
    ]));
  }
  maj(); majTaux();
  return () => g.detruire();
}
