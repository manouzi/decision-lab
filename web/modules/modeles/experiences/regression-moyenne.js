// Régression vers la moyenne : sélectionner les meilleurs d'un premier test, les regarder au second.
import { el, curseur, chiffres, blocHypotheses, blocGraine, aleatoire, fmt, pct } from "../commun.js";

export function simuler({ hasard, graine, n = 1000, part = 0.1 }) {
  const rng = aleatoire(graine);
  const sN = Math.sqrt(1 - hasard), sB = Math.sqrt(hasard);
  const gens = d3.range(n).map(() => { const niv = rng.normale(0, sN); return { t1: niv + rng.normale(0, sB), t2: niv + rng.normale(0, sB) }; });
  const seuil = d3.quantile(gens.map((g) => g.t1).sort(d3.ascending), 1 - part);
  gens.forEach((g) => { g.choisi = g.t1 >= seuil; });
  const choisis = gens.filter((g) => g.choisi);
  return { gens, seuil, moy1: d3.mean(choisis, (g) => g.t1), moy2: d3.mean(choisis, (g) => g.t2), rho: 1 - hasard };
}

export function monter(racine) {
  const p = { hasard: 0.5, graine: 2027 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c1 = curseur({ libelle: "Part du hasard dans le score", min: 0, max: 0.9, pas: 0.05, valeur: p.hasard, format: (v) => pct(v, 0),
    aide: "0 % : le test mesure parfaitement le niveau.", surChangement: (v) => { p.hasard = v; maj(); } });
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, c1.noeud, blocGraine(p.graine, (g) => { p.graine = g; maj(); })), el("div", {}, zoneG, zoneC)),
    blocHypotheses(["Score = niveau stable + chance du jour, tirés selon des lois normales ; variance totale fixée à 1.",
      "La chance est indépendante entre les deux tests ; le niveau ne change pas entre les deux.",
      "On sélectionne les 10 % meilleurs scores du test 1 ; 1 000 personnes fictives."]));
  const L = 520, H = 340, m = 40;
  const svg = d3.select(zoneG).append("svg").attr("viewBox", `0 0 ${L} ${H}`).attr("class", "mm-graphique");
  const x = d3.scaleLinear().domain([-3.5, 3.5]).range([m, L - 12]), y = d3.scaleLinear().domain([-3.5, 3.5]).range([H - m, 12]);
  svg.append("g").attr("class", "mm-axe").attr("transform", `translate(0,${H - m})`).call(d3.axisBottom(x).ticks(7));
  svg.append("g").attr("class", "mm-axe").attr("transform", `translate(${m},0)`).call(d3.axisLeft(y).ticks(7));
  svg.append("text").attr("class", "mm-axe-titre").attr("x", L - 12).attr("y", H - 6).attr("text-anchor", "end").text("test 1 (écarts-types)");
  svg.append("text").attr("class", "mm-axe-titre").attr("x", 4).attr("y", 10).text("test 2");
  svg.append("line").attr("class", "mm-ligne mm-neutre").attr("stroke-dasharray", "5 4").attr("x1", x(-3.5)).attr("y1", y(-3.5)).attr("x2", x(3.5)).attr("y2", y(3.5));
  const gPts = svg.append("g"), gMoy = svg.append("g");
  function maj() {
    const r = simuler(p);
    gPts.selectAll("circle").data(r.gens).join("circle").attr("r", (d) => (d.choisi ? 2.6 : 1.8))
      .attr("class", (d) => (d.choisi ? "mm-point mm-choisi" : "mm-point")).attr("cx", (d) => x(d.t1)).attr("cy", (d) => y(d.t2));
    gMoy.selectAll("*").remove();
    gMoy.append("line").attr("class", "mm-repere").attr("x1", x(r.moy1)).attr("x2", x(r.moy1)).attr("y1", y(r.moy1)).attr("y2", y(r.moy2));
    gMoy.append("circle").attr("class", "mm-repere-point").attr("r", 5).attr("cx", x(r.moy1)).attr("cy", y(r.moy2));
    zoneC.replaceChildren(chiffres([
      { libelle: "Moyenne des sélectionnés au test 1", valeur: fmt(r.moy1, 2) },
      { libelle: "… au test 2", valeur: fmt(r.moy2, 2), note: `théorie : corrélation ${fmt(r.rho, 2)} × ${fmt(r.moy1, 2)} = ${fmt(r.rho * r.moy1, 2)}` },
      { libelle: "Recul sans aucune cause", valeur: r.moy1 ? pct(1 - r.moy2 / r.moy1, 0) : "—" },
    ]));
  }
  maj();
  return () => svg.remove();
}
