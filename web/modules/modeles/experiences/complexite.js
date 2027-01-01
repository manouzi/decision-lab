// Complexité : les interactions possibles croissent en n(n − 1)/2 ; la modularité les réduit.
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, fmt, pct } from "../commun.js";

const NMAX = 60;
const paires = (n) => (n * (n - 1)) / 2;

/** Paires avec m modules aussi égaux que possible, plus une interface par paire de modules. */
export function pairesModulaires(n, m) {
  const k = Math.floor(n / m), reste = n % m;
  let internes = 0;
  for (let i = 0; i < m; i++) internes += paires(k + (i < reste ? 1 : 0));
  return internes + paires(m);
}

export function monter(racine) {
  const p = { n: 20, risque: 0.5, modules: 1 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c1 = curseur({ libelle: "Nombre d'éléments", min: 2, max: NMAX, pas: 1, valeur: p.n, format: (v) => `${v}`, surChangement: (v) => { p.n = v; maj(); } });
  const c2 = curseur({ libelle: "Risque par interaction", min: 0.1, max: 5, pas: 0.1, valeur: p.risque, format: (v) => `${fmt(v, 1)} %`,
    aide: "Probabilité qu'une paire donnée pose problème (fictif).", surChangement: (v) => { p.risque = v; maj(); } });
  const c3 = curseur({ libelle: "Nombre de modules", min: 1, max: 10, pas: 1, valeur: p.modules, format: (v) => (v === 1 ? "aucun découpage" : `${v} modules`),
    aide: "Entre modules, une seule interface par paire de modules.", surChangement: (v) => { p.modules = v; maj(); } });
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, c1.noeud, c2.noeud, c3.noeud), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Sans découpage, chaque élément peut interagir avec tous les autres : n(n − 1)/2 paires.",
      "Chaque interaction pose problème indépendamment des autres, avec la même probabilité.",
      "Avec des modules, les éléments n'interagissent librement qu'à l'intérieur de leur module ; les modules communiquent par une interface.",
    ], ["Modèle jouet : dans un système réel, toutes les paires ne sont pas actives, et les interfaces ont leurs propres risques. Valeurs illustratives."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "nombre d'éléments", yLibelle: "interactions possibles", hauteur: 260 });

  function maj() {
    const m = Math.min(p.modules, p.n);
    const xs = d3.range(2, NMAX + 1);
    g.maj([
      { nom: "sans découpage", points: xs.map((n) => [n, paires(n)]) },
      { nom: `avec ${m} module${m > 1 ? "s" : ""}`, points: xs.map((n) => [n, pairesModulaires(n, Math.min(m, n))]), pointille: true },
      { nom: "nombre d'éléments", points: xs.map((n) => [n, n]), classe: "mm-neutre" },
    ], { yMin: 0, marques: [{ x: p.n, libelle: `${p.n} éléments` }] });
    const q = p.risque / 100;
    const brut = paires(p.n), modulaire = pairesModulaires(p.n, m);
    const pb = (k) => 1 - Math.pow(1 - q, k);
    zoneC.replaceChildren(chiffres([
      { libelle: "Interactions possibles", valeur: fmt(brut, 0), note: `pour ${p.n} éléments` },
      { libelle: "Probabilité d'au moins un problème", valeur: pct(pb(brut), 0), classe: pb(brut) > 0.5 ? "mm-alerte" : "" },
      { libelle: "Avec le découpage choisi", valeur: `${fmt(modulaire, 0)} interactions`, note: `probabilité d'au moins un problème : ${pct(pb(modulaire), 0)}` },
    ]),
    el("p", { class: "mm-lecture" }, m === 1
      ? "Doubler le nombre d'éléments multiplie à peu près par quatre les interactions possibles. Essayez de découper en modules."
      : "Le découpage réduit fortement les interactions : c'est l'idée de quasi-décomposabilité de Simon. Trop de modules fait toutefois remonter le nombre d'interfaces."));
  }
  maj();
  return () => g.detruire();
}
