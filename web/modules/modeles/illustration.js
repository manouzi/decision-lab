// Illustrations statiques des modèles, décrites dans contenus/modeles/<id>.yaml (rubrique 3).
// Types : boucle (diagramme causal), chaine (ordres de conséquences), courbes (formules
// prédéfinies), barres, matrice (icônes en fréquences naturelles).
import { aleatoire, barres, fmt, graphiqueLignes } from "./commun.js";

const FORMULES = {
  lineaire: (x) => 10 + 10 * x,
  exponentielle: (x) => 10 * Math.pow(11, x / 10),
  identite: (x) => x,
  regression: (x) => 0.5 * x,
  concave: (x) => 10 * Math.log(1 + x),
  logistique: (x) => 100 / (1 + Math.exp(-(x - 10) / 2)),
  seuil: (x) => (x < 10 ? 10 + x : 60 + x),
  "goodhart-mesure": (x) => 1 + 0.55 * x - 0.02 * x * x,
  "goodhart-reel": (x) => 1 + 0.15 * x - 0.08 * x * x,
  "n-carre": (x) => (x * (x - 1)) / 2,
  racine: (x) => 10 * Math.sqrt(x),
  "marge-echec": (x) => 100 * (1 - normaleCdf(x / 10)),
  "cout-retard": (x) => 5 * x * x / 20,
  "n-log-n": (x) => (x > 1 ? x * Math.log(x) : 0),
  "paysage-accidente": (x) => 20 + 6 * Math.sin(1.4 * x) + 8 * Math.sin(0.3 * x - 1.2) + 0.4 * x,
  "lognormale-densite": (x) => (x > 0 ? 100 * Math.exp(-Math.pow(Math.log(x / 5), 2) / (2 * 0.25)) / (x * 0.5 * Math.sqrt(2 * Math.PI)) : 0),
  "benefice-marginal": (x) => 100 - 4 * x,
  "cout-marginal-prive": (x) => 20 + 2 * x,
  "cout-marginal-social": (x) => 32 + 2 * x,
  "concave-marginale": (x) => 10 / (1 + x),
};
const DOMAINES = { identite: [-3, 3], regression: [-3, 3], "goodhart-mesure": [0, 4], "goodhart-reel": [0, 4], "marge-echec": [-20, 30] };

function normaleCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

export function dessinerIllustration(el, ill) {
  el.replaceChildren();
  const f = { boucle, chaine, courbes, barres: barresIll, matrice }[ill.type];
  return f ? f(el, ill) : () => {};
}

function courbes(el, ill) {
  const noms = (ill.series || []).map((s) => s.formule);
  const [a, b] = DOMAINES[noms[0]] || ill.domaine || [0, 20];
  const xs = d3.range(a, b + 1e-9, (b - a) / 80);
  const g = graphiqueLignes(el, { xLibelle: ill.axe_x || "", yLibelle: ill.axe_y || "", hauteur: ill.nuage ? 300 : 240 });
  const opts = { yMin: ill.y_min ?? undefined };
  if (ill.nuage) Object.assign(opts, { xMin: a, xMax: b, yMin: a, yMax: b });
  const { x, y } = g.maj(ill.series.map((s) => ({ nom: s.libelle, points: xs.map((v) => [v, (FORMULES[s.formule] || (() => 0))(v)]), pointille: s.pointille })), opts);
  let note = null;
  if (ill.nuage) note = nuage(el, g.svg, x, y, ill.nuage, [a, b]);
  return () => { g.detruire(); if (note) note.remove(); };
}

// Nuage simulé (couple normal de corrélation donnée), tiré avec une graine affichée :
// la légende décrit exactement ce qui est dessiné, pente observée comprise.
function nuage(el, svg, x, y, opt, [a, b]) {
  const n = opt.n || 300, rho = opt.correlation ?? 0.5, graine = opt.graine ?? 1;
  const alea = aleatoire(graine);
  const pts = d3.range(n).map(() => {
    const u = alea.normale(), v = alea.normale();
    return [u, rho * u + Math.sqrt(1 - rho * rho) * v];
  });
  const mx = d3.mean(pts, (p) => p[0]), my = d3.mean(pts, (p) => p[1]);
  const pente = d3.sum(pts, (p) => (p[0] - mx) * (p[1] - my)) / d3.sum(pts, (p) => (p[0] - mx) ** 2);
  const dedans = pts.filter((p) => p[0] >= a && p[0] <= b && p[1] >= a && p[1] <= b);
  svg.append("g").attr("class", "mm-nuage").lower()
    .selectAll("circle").data(dedans).join("circle")
    .attr("cx", (p) => x(p[0])).attr("cy", (p) => y(p[1])).attr("r", 2.4);
  const note = document.createElement("p");
  note.className = "mm-aide mm-nuage-note";
  note.textContent = `${n} personnes simulées (corrélation ${fmt(rho, 1)}, graine ${graine}) ; pente observée sur ce tirage : ${fmt(pente, 2)}.`
    + (dedans.length < n ? ` ${n - dedans.length} points hors du cadre ne sont pas dessinés.` : "");
  el.append(note);
  return note;
}

function barresIll(el, ill) {
  const b = barres(el, ill.series.map((s) => ({ libelle: s.libelle, valeur: s.valeur, classe: s.classe })), { unite: ill.unite || "" });
  return b.detruire;
}

function matrice(el, ill) {
  const total = ill.total || 1000;
  const cases = [];
  for (const g of ill.groupes) for (let i = 0; i < g.nombre; i++) cases.push(g.role);
  while (cases.length < total) cases.push("vn");
  const div = document.createElement("div");
  div.className = "mm-icones mm-icones-petites";
  div.innerHTML = cases.map((r) => `<span class="mm-ic mm-ic-${{ "vrai-positif": "vp", "faux-negatif": "fn", "faux-positif": "fp", "vrai-negatif": "vn" }[r] || "vn"}"></span>`).join("");
  el.append(div);
  return () => div.remove();
}

function chaine(el, ill) {
  const ordres = d3.groups(ill.etapes, (e) => e.ordre).sort((x, y) => x[0] - y[0]);
  const L = 640, colL = L / ordres.length, boiteL = colL - 28, boiteH = 54;
  const H = Math.max(...ordres.map((o) => o[1].length)) * (boiteH + 14) + 40;
  const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${L} ${H}`).attr("class", "mm-graphique mm-schema");
  defsFleche(svg);
  const pos = new Map();
  ordres.forEach(([ordre, etapes], i) => {
    svg.append("text").attr("class", "mm-axe-titre").attr("x", i * colL + 14).attr("y", 14)
      .text(ordre === 0 ? "action" : `${ordre}ᵉ ordre`.replace("1ᵉ", "1er"));
    const y0 = (H - 20 - etapes.length * (boiteH + 14)) / 2 + 20;
    etapes.forEach((e, j) => {
      const x = i * colL + 14, y = y0 + j * (boiteH + 14);
      pos.set(e, { x, y });
      const g = svg.append("g").attr("class", `mm-boite mm-ordre-${Math.min(ordre, 3)}`);
      g.append("rect").attr("x", x).attr("y", y).attr("width", boiteL).attr("height", boiteH).attr("rx", 8);
      texteMultiligne(g, e.libelle, x + boiteL / 2, y + boiteH / 2, boiteL - 14);
    });
  });
  for (let i = 0; i + 1 < ordres.length; i++) {
    for (const a of ordres[i][1]) for (const b of ordres[i + 1][1]) {
      const pa = pos.get(a), pb = pos.get(b);
      svg.append("path").attr("class", "mm-fleche").attr("marker-end", "url(#mm-pointe)")
        .attr("d", `M${pa.x + boiteL},${pa.y + boiteH / 2} C${pa.x + boiteL + 14},${pa.y + boiteH / 2} ${pb.x - 14},${pb.y + boiteH / 2} ${pb.x - 3},${pb.y + boiteH / 2}`);
    }
  }
  return () => svg.remove();
}

function boucle(el, ill) {
  const L = 560, H = 360, cx = L / 2, cy = H / 2, R = 125;
  const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${L} ${H}`).attr("class", "mm-graphique mm-schema");
  defsFleche(svg);
  const n = ill.noeuds.length;
  const pos = new Map(ill.noeuds.map((nom, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return [nom, { x: cx + R * 1.35 * Math.cos(a), y: cy + R * Math.sin(a) }];
  }));
  for (const [a, b, signe] of ill.liens) {
    const pa = pos.get(a), pb = pos.get(b);
    const dx = pb.x - pa.x, dy = pb.y - pa.y, d = Math.hypot(dx, dy);
    const ux = dx / d, uy = dy / d;
    const sx = pa.x + ux * 42, sy = pa.y + uy * 20, ex = pb.x - ux * 44, ey = pb.y - uy * 22;
    const mx = (sx + ex) / 2 - uy * 28, my = (sy + ey) / 2 + ux * 28;
    svg.append("path").attr("class", "mm-fleche").attr("marker-end", "url(#mm-pointe)").attr("d", `M${sx},${sy} Q${mx},${my} ${ex},${ey}`);
    svg.append("text").attr("class", `mm-signe ${signe === "+" ? "plus" : "moins"}`).attr("x", mx).attr("y", my + 4).attr("text-anchor", "middle").text(signe);
  }
  for (const b of ill.boucles || []) {
    const pts = b.noeuds.map((x) => pos.get(x));
    const bx = d3.mean(pts, (p) => p.x), by = d3.mean(pts, (p) => p.y);
    const g = svg.append("g").attr("class", "mm-boucle-etiquette");
    g.append("circle").attr("cx", bx).attr("cy", by).attr("r", 15);
    g.append("text").attr("x", bx).attr("y", by + 5).attr("text-anchor", "middle").text(b.libelle);
  }
  for (const [nom, p] of pos) {
    const g = svg.append("g").attr("class", "mm-noeud-schema");
    g.append("rect").attr("x", p.x - 48).attr("y", p.y - 17).attr("width", 96).attr("height", 34).attr("rx", 17);
    texteMultiligne(g, nom, p.x, p.y, 90);
  }
  return () => svg.remove();
}

function defsFleche(svg) {
  svg.append("defs").append("marker").attr("id", "mm-pointe").attr("viewBox", "0 0 10 10").attr("refX", 9).attr("refY", 5)
    .attr("markerWidth", 7).attr("markerHeight", 7).attr("orient", "auto-start-reverse")
    .append("path").attr("d", "M0,0 L10,5 L0,10 z").attr("class", "mm-pointe");
}

function texteMultiligne(g, texte, x, y, largeur) {
  const mots = String(texte).split(/\s+/), lignes = [];
  let cur = "";
  const maxCar = Math.max(8, Math.floor(largeur / 6.6));
  for (const m of mots) { if ((cur + " " + m).trim().length > maxCar && cur) { lignes.push(cur); cur = m; } else cur = (cur + " " + m).trim(); }
  if (cur) lignes.push(cur);
  const t = g.append("text").attr("text-anchor", "middle").attr("class", "mm-schema-texte");
  lignes.forEach((l, i) => t.append("tspan").attr("x", x).attr("y", y + (i - (lignes.length - 1) / 2) * 14 + 4).text(l));
}
