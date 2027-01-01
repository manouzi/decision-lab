// Raisonnement bayésien : test diagnostique en fréquences naturelles, puis mises à jour successives.
import { el, curseur, chiffres, blocHypotheses, fmt, pct } from "../commun.js";

export function posterieur(apriori, sens, fp, positif = true) {
  const lr = positif ? sens / fp : (1 - sens) / (1 - fp);
  const coteA = apriori / (1 - apriori), coteP = coteA * lr;
  return { lr, coteA, coteP, p: coteP / (1 + coteP) };
}

const coteTexte = (c) => (c >= 1 ? `${fmt(c, 2)} contre 1` : `1 contre ${fmt(1 / c, c > 0.01 ? 1 : 0)}`);

export function monter(racine) {
  const p = { apriori: 0.01, sens: 0.9, fp: 0.09 };
  let chaine = [];
  const grille = el("div", { class: "mm-icones", role: "img", "aria-label": "1 000 personnes" });
  const zoneC = el("div"), zoneChaine = el("div", { class: "mm-chaine-maj" });
  const sliders = [
    curseur({ libelle: "Fréquence de la maladie (a priori)", min: 0.001, max: 0.5, pas: 0.001, valeur: p.apriori, format: (v) => pct(v, v < 0.01 ? 1 : 0), surChangement: (v) => { p.apriori = v; chaine = []; maj(); } }),
    curseur({ libelle: "Sensibilité du test", min: 0.5, max: 0.999, pas: 0.001, valeur: p.sens, format: (v) => pct(v, 1), aide: "Part des malades testés positifs.", surChangement: (v) => { p.sens = v; chaine = []; maj(); } }),
    curseur({ libelle: "Taux de faux positifs", min: 0.001, max: 0.3, pas: 0.001, valeur: p.fp, format: (v) => pct(v, 1), aide: "Part des personnes saines testées positives.", surChangement: (v) => { p.fp = v; chaine = []; maj(); } }),
  ];
  const btn = (txt, pos) => el("button", { type: "button", class: "mm-bouton", onclick: () => { chaine.push(pos); maj(); } }, txt);
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, ...sliders.map((s) => s.noeud)), el("div", {}, grille, zoneC)),
    el("h4", { class: "mm-sous-titre" }, "Mises à jour successives"),
    el("p", { class: "mm-aide" }, "Chaque nouveau test indépendant part de la croyance précédente."),
    el("div", { class: "mm-boutons" }, btn("+ test positif", true), btn("+ test négatif", false),
      el("button", { type: "button", class: "mm-bouton-discret", onclick: () => { chaine = []; maj(); } }, "Recommencer")),
    zoneChaine,
    blocHypotheses(["Les tests successifs sont indépendants conditionnellement à l'état (malade ou non) : hypothèse forte.",
      "Sensibilité et faux positifs sont connus exactement ; en pratique ils sont eux-mêmes estimés avec incertitude.",
      "1 000 personnes : les effectifs affichés sont arrondis."]));
  function maj() {
    const malades = Math.round(1000 * p.apriori), vp = Math.round(malades * p.sens), fpN = Math.round((1000 - malades) * p.fp);
    const cases = [];
    for (let i = 0; i < 1000; i++) {
      const cl = i < vp ? "vp" : i < malades ? "fn" : i < malades + fpN ? "fp" : "vn";
      cases.push(`<span class="mm-ic mm-ic-${cl}"></span>`);
    }
    grille.innerHTML = cases.join("");
    const r = posterieur(p.apriori, p.sens, p.fp);
    zoneC.replaceChildren(
      el("p", { class: "mm-legende-icones" }, el("span", { class: "mm-ic mm-ic-vp" }), ` malades positifs (${vp}) `, el("span", { class: "mm-ic mm-ic-fn" }), ` malades négatifs (${malades - vp}) `,
        el("span", { class: "mm-ic mm-ic-fp" }), ` sains positifs (${fpN}) `, el("span", { class: "mm-ic mm-ic-vn" }), " sains négatifs"),
      chiffres([
        { libelle: "Cote a priori", valeur: coteTexte(r.coteA) },
        { libelle: "× rapport de vraisemblance", valeur: fmt(r.lr, 2), note: "sensibilité / faux positifs" },
        { libelle: "= cote a posteriori", valeur: coteTexte(r.coteP) },
        { libelle: "Probabilité d'être malade si positif", valeur: pct(r.p, 1), note: `en effectifs : ${vp} / (${vp} + ${fpN})`, classe: "mm-fort" },
      ]));
    let q = p.apriori;
    const etapes = [el("span", { class: "mm-etape" }, `départ ${pct(q, 1)}`)];
    for (const pos of chaine) { q = posterieur(q, p.sens, p.fp, pos).p; etapes.push(el("span", { class: `mm-etape ${pos ? "pos" : "neg"}` }, `${pos ? "positif" : "négatif"} → ${pct(q, 1)}`)); }
    zoneChaine.replaceChildren(...etapes);
  }
  maj();
  return () => {};
}
