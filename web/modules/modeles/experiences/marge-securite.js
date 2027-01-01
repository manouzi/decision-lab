// Marge de sécurité : capacité prévue face à une demande incertaine (loi normale).
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, fmt, pct } from "../commun.js";

const ATTENDU = 100;

export function normaleCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - q : q;
}

export function monter(racine) {
  const p = { marge: 10, incertitude: 10, ratio: 100 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c1 = curseur({ libelle: "Marge prévue", min: -10, max: 60, pas: 1, valeur: p.marge, format: (v) => `${v} unités (capacité ${ATTENDU + v})`,
    surChangement: (v) => { p.marge = v; maj(); } });
  const c2 = curseur({ libelle: "Incertitude de la demande", min: 2, max: 30, pas: 1, valeur: p.incertitude, format: (v) => `écart type ${v}`,
    surChangement: (v) => { p.incertitude = v; maj(); } });
  const c3 = curseur({ libelle: "Gravité d'une défaillance", min: 5, max: 500, pas: 5, valeur: p.ratio, format: (v) => `${v} × le coût d'une unité`,
    aide: "Coût d'une défaillance, rapporté au coût d'une unité de capacité en plus.", surChangement: (v) => { p.ratio = v; maj(); } });
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, c1.noeud, c2.noeud, c3.noeud), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      `La demande suit une loi normale de moyenne ${ATTENDU} ; la défaillance survient si elle dépasse la capacité.`,
      "Coût attendu, mesuré par rapport à une capacité égale à la demande attendue = marge (une unité coûte 1) + gravité × probabilité de défaillance (une défaillance coûte toujours la même chose, quelle que soit son ampleur).",
      "Valeurs fictives ; l'incertitude est supposée connue, ce qui est rarement le cas.",
    ], ["Si les écarts extrêmes sont plus fréquents qu'avec une loi normale, ce calcul sous-estime le risque."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "marge prévue (unités)", yLibelle: "probabilité de défaillance (%)", hauteur: 260 });

  function maj() {
    const pEchec = (m) => 1 - normaleCdf(m / p.incertitude);
    const cout = (m) => m + p.ratio * pEchec(m); // une marge négative est une économie de capacité
    const xs = d3.range(-10, 60.001, 0.5);
    const optimum = xs.reduce((a, b) => (cout(b) < cout(a) ? b : a));
    g.maj([{ nom: "probabilité de défaillance", points: xs.map((m) => [m, 100 * pEchec(m)]) }],
      { yMin: 0, yMax: 100, marques: [{ x: p.marge, libelle: "votre marge" }, { x: optimum, libelle: "coût attendu minimal", decalage: 14 }] });
    const pe = pEchec(p.marge);
    zoneC.replaceChildren(chiffres([
      { libelle: "Probabilité de défaillance", valeur: pct(pe, pe < 0.01 ? 2 : 1), classe: pe > 0.2 ? "mm-alerte" : "" },
      { libelle: "Coût attendu", valeur: fmt(cout(p.marge), 1), note: `marge ${fmt(p.marge, 0)} + défaillances ${fmt(p.ratio * pe, 1)} (unités de coût, par rapport à une capacité de ${ATTENDU})` },
      { libelle: "Marge au coût attendu minimal", valeur: `${fmt(optimum, 1)} unités`, note: `soit ${fmt(optimum / p.incertitude, 1)} écart type` },
    ]),
    el("p", { class: "mm-lecture" }, p.marge <= 0
      ? "Sans marge, la capacité est dépassée au moins une fois sur deux : prévoir « la valeur attendue », c'est accepter d'échouer souvent."
      : `La bonne marge se mesure en écarts types, pas en unités : doubler l'incertitude double la marge nécessaire pour le même risque. Plus la défaillance est grave, plus la marge optimale s'élargit.`));
  }
  maj();
  return () => g.detruire();
}
