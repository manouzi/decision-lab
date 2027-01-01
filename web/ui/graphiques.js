// Decision Lab — graphiques D3 du design system v1.
// Propriété : direction artistique. Contrat : CONTRATS §7.
// Toutes les fonctions : (el, donnees, options) → { maj(donnees, options?), detruire() }.
// D3 v7 est global (`d3`). Couleurs : variables CSS (--serie-1…6, --sequentiel…),
// donc le thème clair/sombre s'applique sans recalcul.
// Principes : marques fines, axes discrets, étiquettes directes sélectives, bulle au survol,
// tableau des données disponible (accessibilité), aucune couleur « gagnante ».

const SERIES = [1, 2, 3, 4, 5, 6].map((i) => `var(--serie-${i})`);
const TIRETS = [null, "6 3", "2 3", "8 3 2 3", "1 2", "10 4"]; // second codage des séries
// Précision adaptative : pas de fausse précision (212 et non 212,41 ; 0,37 et non 0,3712).
const fmt = (v, d) => {
  if (v == null || Number.isNaN(v)) return "—";
  const a = Math.abs(v);
  const dec = d ?? (a >= 100 ? 0 : a >= 10 ? 1 : 2);
  return Number(v).toLocaleString("fr-FR", { maximumFractionDigits: dec });
};
export { fmt as formatNombre };
// Lecture seule (étiquettes, fourchettes) : trois chiffres significatifs au-delà de 1 000 et vrai signe moins.
// Ne pas l'utiliser dans un champ saisissable : le texte arrondi ne se relit pas comme la valeur exacte.
export const formatLecture = (v) => {
  if (v == null || Number.isNaN(v)) return "—";
  const a = Math.abs(v);
  const r = a >= 1000 ? Number(a.toPrecision(3)) : a;
  return (v < 0 && r !== 0 ? "\u2212" : "") + fmt(r);
};

/** Couleur de la i-ème série (ordre fixe : suivre l'entité, jamais le rang). */
export const couleurSerie = (i) => SERIES[i % SERIES.length];

function cadre(el, options, classe) {
  const d3 = window.d3;
  el.innerHTML = "";
  const racine = d3.select(el).append("div").attr("class", "dl-graphe " + classe);
  if (options.titre) racine.append("div").attr("class", "visuellement-cache").text(options.titre);
  const legende = racine.append("div").attr("class", "dl-legende");
  const svg = racine.append("svg").attr("role", "img").attr("aria-label", options.titre || classe);
  const bulle = racine.append("div").attr("class", "dl-bulle");
  const tableau = racine.append("details").attr("class", "dl-graphe-tableau");
  tableau.append("summary").text("Voir les données en tableau");
  const table = tableau.append("table");
  const marges = Object.assign({ haut: 16, droite: 24, bas: 40, gauche: 52 }, options.marges || {});
  const largeur = () => Math.max(240, options.largeur || el.clientWidth || 640);
  const hauteur = options.hauteur || 280;
  return { d3, racine, legende, svg, bulle, table, marges, largeur, hauteur };
}

function observerTaille(el, rendre, options) {
  if (options.largeur || typeof ResizeObserver === "undefined") return () => {};
  let l = el.clientWidth;
  const ro = new ResizeObserver(() => { if (Math.abs(el.clientWidth - l) > 4) { l = el.clientWidth; rendre(); } });
  ro.observe(el);
  return () => ro.disconnect();
}

function montrerBulle(c, evt, contenu) {
  const [x, y] = window.d3.pointer(evt, c.racine.node());
  const l = c.racine.node().clientWidth;
  c.bulle.html(contenu).style("opacity", 1)
    .style("left", Math.min(x + 14, l - 180) + "px").style("top", Math.max(0, y - 10) + "px");
}
const cacherBulle = (c) => c.bulle.style("opacity", 0);

function remplirTableau(c, entetes, lignes) {
  c.table.html("");
  c.table.append("thead").append("tr").selectAll("th").data(entetes).join("th").text((d) => d);
  c.table.append("tbody").selectAll("tr").data(lignes).join("tr")
    .selectAll("td").data((l) => l).join("td").text((d) => (typeof d === "number" ? fmt(d) : d));
}

function axes(c, g, x, y, l, hAire, options) {
  const d3 = c.d3;
  g.append("g").attr("class", "grille").call(d3.axisLeft(y).ticks(5).tickSize(-l).tickFormat(""));
  g.append("g").attr("class", "axe base").attr("transform", `translate(0,${hAire})`)
    .call(d3.axisBottom(x).ticks(Math.max(2, Math.floor(l / 90))).tickSizeOuter(0).tickFormat(options.formatX || ((v) => fmt(v))));
  g.append("g").attr("class", "axe").call(d3.axisLeft(y).ticks(5).tickSize(0).tickPadding(8).tickFormat(options.formatY || ((v) => fmt(v))))
    .call((s) => s.select(".domain").remove());
  if (options.axeX) g.append("text").attr("class", "titre-axe").attr("x", l).attr("y", hAire + 34).attr("text-anchor", "end").text(options.axeX);
  if (options.axeY) g.append("text").attr("class", "titre-axe").attr("x", 0).attr("y", -6).text(options.axeY);
}

function quantile(tri, p) { return window.d3.quantileSorted(tri, p); }

/**
 * Histogramme.
 * donnees : { valeurs: number[] }  ou  { classes: [{x0, x1, n}] }
 * options : { classes (nb), unite, quantiles: [0.1,0.5,0.9], reperes: [{x, libelle}], axeX, titre, hauteur,
 *   seuil: { x, reussite: "au-dessus"|"en-dessous", libelle }  — partage réussite / échec (l'échec en gris hachuré),
 *   comparaison: { valeurs | classes, libelle }  — seconde distribution en contour (« et si cette hypothèse était fausse ? »),
 *   partMax: 0.12 — part maximale de l'axe vertical, commune à des petits multiples ; domaineX: [min, max] — axe horizontal commun }
 */
export function histogramme(el, donnees, options = {}) {
  let D = donnees, O = options;
  const rendre = () => {
    const c = cadre(el, O, "histogramme");
    const d3 = c.d3, m = c.marges, L = c.largeur(), H = c.hauteur, l = L - m.gauche - m.droite, hA = H - m.haut - m.bas;
    c.svg.attr("width", L).attr("height", H).attr("viewBox", `0 0 ${L} ${H}`);
    const g = c.svg.append("g").attr("transform", `translate(${m.gauche},${m.haut})`);
    let classes, tri = null;
    if (D.classes) classes = D.classes;
    else {
      tri = Float64Array.from(D.valeurs || []).sort();
      const dom = d3.extent(tri);
      classes = d3.bin().domain(dom).thresholds(O.classes || 30)(tri).map((b) => ({ x0: b.x0, x1: b.x1, n: b.length }));
    }
    const total = d3.sum(classes, (b) => b.n) || 1;
    // Seconde distribution (comparaison) : mêmes bornes de classes pour rester comparable
    let comp = null;
    if (O.comparaison) {
      const C = O.comparaison;
      comp = C.classes || (() => {
        const v = Float64Array.from(C.valeurs || []).sort();
        const bornes = [classes[0].x0, ...classes.map((b) => b.x1)];
        const lo = Math.min(bornes[0], v[0] ?? bornes[0]), hi = Math.max(bornes[bornes.length - 1], v[v.length - 1] ?? 0);
        const pas = classes[0].x1 - classes[0].x0 || 1;
        const seuils = d3.range(lo, hi + pas, pas);
        return d3.bin().domain([lo, hi]).thresholds(seuils)(v).map((b) => ({ x0: b.x0, x1: b.x1, n: b.length }));
      })();
    }
    const totalC = comp ? d3.sum(comp, (b) => b.n) || 1 : 1;
    const tout = comp ? classes.concat(comp) : classes;
    const x = d3.scaleLinear().domain([d3.min(tout, (b) => b.x0), d3.max(tout, (b) => b.x1)]).nice().range([0, l]);
    // partMax : échelle verticale imposée (petits multiples comparables) ; domaineX : échelle horizontale imposée
    const y = d3.scaleLinear().domain([0, O.partMax || Math.max(d3.max(classes, (b) => b.n / total) || 0, comp ? d3.max(comp, (b) => b.n / totalC) : 0) || 1]).nice().range([hA, 0]);
    if (O.domaineX) x.domain(O.domaineX);
    const S = O.seuil, echec = (b) => S && (S.reussite === "en-dessous" ? (b.x0 + b.x1) / 2 > S.x : (b.x0 + b.x1) / 2 < S.x);
    if (S && !c.svg.select("defs").size()) {
      c.svg.append("defs").html(`<pattern id="dl-hachure-echec" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" style="fill:var(--neutre-graphe);fill-opacity:.35"/><line x1="0" y1="0" x2="0" y2="6" style="stroke:var(--neutre-graphe);stroke-width:2"/></pattern>`);
    }
    axes(c, g, x, y, l, hA, { ...O, formatY: (v) => fmt(v * 100, 1) + " %" });
    g.append("g").selectAll("rect").data(classes).join("rect")
      .attr("x", (b) => x(b.x0) + 1).attr("width", (b) => Math.max(1, x(b.x1) - x(b.x0) - 2))
      .attr("y", (b) => y(b.n / total)).attr("height", (b) => hA - y(b.n / total))
      .attr("rx", 1.5).style("fill", (b) => (echec(b) ? "url(#dl-hachure-echec)" : "var(--sequentiel)")).style("fill-opacity", (b) => (echec(b) ? 1 : 0.78))
      .on("mousemove", (e, b) => montrerBulle(c, e, `<b>${fmt(b.x0)} – ${fmt(b.x1)}</b>${O.unite ? " " + O.unite : ""}<div class="meta">${fmt((b.n / total) * 100, 1)} % des tirages${S ? (echec(b) ? " · échec" : " · réussite") : ""}</div>`))
      .on("mouseleave", () => cacherBulle(c));
    if (comp) {
      const ligne = d3.line().curve(d3.curveStepAfter).x((p) => x(p[0])).y((p) => y(p[1]));
      const pts = comp.flatMap((b) => [[b.x0, b.n / totalC]]).concat([[comp[comp.length - 1].x1, comp[comp.length - 1].n / totalC], [comp[comp.length - 1].x1, 0]]);
      g.append("path").attr("class", "comparaison").attr("d", ligne([[comp[0].x0, 0], ...pts]))
        .style("fill", "none").style("stroke", "var(--accent-2)").style("stroke-width", 2).style("stroke-dasharray", "5 3");
    }
    if (S) {
      g.append("line").attr("class", "seuil").attr("x1", x(S.x)).attr("x2", x(S.x)).attr("y1", -12).attr("y2", hA)
        .style("stroke", "var(--encre)").style("stroke-width", 1.5);
      const droite = S.reussite !== "en-dessous";
      g.append("text").attr("class", "etiquette").attr("x", x(S.x) + (droite ? 6 : -6)).attr("y", 54).attr("text-anchor", droite ? "start" : "end")
        .text((S.libelle || "réussite") + (droite ? " →" : "")).style("paint-order", "stroke").style("stroke", "var(--surface)").style("stroke-width", 4);
      g.append("text").attr("class", "etiquette-douce").attr("x", x(S.x) + (droite ? -6 : 6)).attr("y", 54).attr("text-anchor", droite ? "end" : "start")
        .text((droite ? "← " : "") + "échec" + (droite ? "" : " →")).style("paint-order", "stroke").style("stroke", "var(--surface)").style("stroke-width", 4);
    }
    const reperes = [...(O.reperes || [])];
    if (tri && tri.length && O.quantiles !== false) {
      (O.quantiles || [0.1, 0.5, 0.9]).forEach((p) => reperes.push({ x: quantile(tri, p), libelle: `P${Math.round(p * 100)} ${fmt(quantile(tri, p))}` }));
    }
    const rg = g.append("g");
    reperes.forEach((r, i) => {
      rg.append("line").attr("class", "repere").attr("x1", x(r.x)).attr("x2", x(r.x)).attr("y1", -4).attr("y2", hA);
      rg.append("text").attr("class", "etiquette-douce").attr("x", x(r.x) + 4).attr("y", 8 + (i % 3) * 14).text(r.libelle)
        .style("paint-order", "stroke").style("stroke", "var(--surface)").style("stroke-width", 4);
    });
    remplirTableau(c, ["de", "à", "part (%)"], classes.map((b) => [b.x0, b.x1, (b.n / total) * 100]));
    if (comp || S) {
      c.legende.html([
        `<span><svg width="12" height="12"><rect width="12" height="12" style="fill:var(--sequentiel);fill-opacity:.78"/></svg>${O.libelle || "futurs simulés"}</span>`,
        S ? `<span><svg width="12" height="12"><rect width="12" height="12" fill="url(#dl-hachure-echec)"/></svg>futurs en échec</span>` : "",
        comp ? `<span><svg width="18" height="12"><line x1="0" x2="18" y1="6" y2="6" style="stroke:var(--accent-2);stroke-width:2;stroke-dasharray:5 3"/></svg>${O.comparaison.libelle || "variante"}</span>` : "",
      ].join(""));
    } else c.legende.remove();
  };
  rendre();
  const stop = observerTaille(el, rendre, O);
  return { maj(d, o) { D = d; if (o) O = { ...O, ...o }; rendre(); }, detruire() { stop(); el.innerHTML = ""; } };
}

/**
 * Courbes (plusieurs séries, même axe Y — jamais deux échelles).
 * donnees : { series: [{ nom, points: [{x, y}] }] }
 * options : { axeX, axeY, formatX, formatY, titre, hauteur, yZero (bool) }
 */
export function courbes(el, donnees, options = {}) {
  let D = donnees, O = options;
  const rendre = () => {
    const c = cadre(el, O, "courbes");
    const d3 = c.d3, m = { ...c.marges, droite: Math.max(c.marges.droite, 110) }, L = c.largeur(), H = c.hauteur, l = L - m.gauche - m.droite, hA = H - m.haut - m.bas;
    c.svg.attr("width", L).attr("height", H).attr("viewBox", `0 0 ${L} ${H}`);
    const g = c.svg.append("g").attr("transform", `translate(${m.gauche},${m.haut})`);
    const series = D.series || [];
    const tous = series.flatMap((s) => s.points);
    const x = d3.scaleLinear().domain(d3.extent(tous, (p) => p.x)).range([0, l]);
    const ext = d3.extent(tous, (p) => p.y);
    const y = d3.scaleLinear().domain(O.yZero === false ? ext : [Math.min(0, ext[0]), ext[1]]).nice().range([hA, 0]);
    axes(c, g, x, y, l, hA, O);
    const ligne = d3.line().x((p) => x(p.x)).y((p) => y(p.y)).curve(d3.curveMonotoneX);
    series.forEach((s, i) => {
      g.append("path").datum(s.points).attr("d", ligne).style("fill", "none").style("stroke", couleurSerie(i))
        .style("stroke-width", 2).style("stroke-dasharray", TIRETS[i % TIRETS.length]);
      const dernier = s.points[s.points.length - 1];
      if (dernier && series.length <= 6) g.append("text").attr("class", "etiquette").attr("x", l + 8).attr("y", y(dernier.y) + 4).text(s.nom);
    });
    // Anti-collision simple des étiquettes de fin
    const etiq = g.selectAll("text.etiquette").nodes().sort((a, b) => a.getAttribute("y") - b.getAttribute("y"));
    for (let k = 1; k < etiq.length; k++) { const p = +etiq[k - 1].getAttribute("y"), q = +etiq[k].getAttribute("y"); if (q - p < 14) etiq[k].setAttribute("y", p + 14); }
    if (series.length >= 2) c.legende.selectAll("span").data(series).join("span").html((s, i) =>
      `<svg width="22" height="8"><line x1="0" y1="4" x2="22" y2="4" style="stroke:${couleurSerie(i)};stroke-width:2;stroke-dasharray:${TIRETS[i] || "none"}"/></svg>${s.nom}`);
    else c.legende.remove();
    // Réticule + bulle
    const reticule = g.append("line").attr("class", "repere").attr("y1", 0).attr("y2", hA).style("opacity", 0);
    g.append("rect").attr("width", l).attr("height", hA).style("fill", "transparent")
      .on("mousemove", (e) => {
        const xv = x.invert(d3.pointer(e)[0]);
        reticule.attr("x1", x(xv)).attr("x2", x(xv)).style("opacity", 1);
        const lignes = series.map((s, i) => { const p = s.points[d3.bisector((q) => q.x).center(s.points, xv)]; return p ? `<div><span style="color:${couleurSerie(i)}">—</span> ${s.nom} : <b>${fmt(p.y)}</b></div>` : ""; });
        montrerBulle(c, e, `<div class="meta">${O.axeX || "x"} ${fmt(xv)}</div>${lignes.join("")}`);
      })
      .on("mouseleave", () => { reticule.style("opacity", 0); cacherBulle(c); });
    remplirTableau(c, ["série", "x", "y"], series.flatMap((s) => s.points.map((p) => [s.nom, p.x, p.y])));
  };
  rendre();
  const stop = observerTaille(el, rendre, O);
  return { maj(d, o) { D = d; if (o) O = { ...O, ...o }; rendre(); }, detruire() { stop(); el.innerHTML = ""; } };
}

/**
 * Bandes de quantiles dans le temps (éventail).
 * donnees : { points: [{ x, p05, p25, p50, p75, p95 }] }  (p05/p95 ou p10/p90 acceptés)
 * options : { axeX, axeY, unite, titre, hauteur, reference: [{x, y}] (trajectoire observée éventuelle) }
 */
export function bandes(el, donnees, options = {}) {
  let D = donnees, O = options;
  const rendre = () => {
    const c = cadre(el, O, "bandes");
    const d3 = c.d3, m = { ...c.marges, droite: Math.max(c.marges.droite, 90) }, L = c.largeur(), H = c.hauteur, l = L - m.gauche - m.droite, hA = H - m.haut - m.bas;
    c.svg.attr("width", L).attr("height", H).attr("viewBox", `0 0 ${L} ${H}`);
    const g = c.svg.append("g").attr("transform", `translate(${m.gauche},${m.haut})`);
    const P = (D.points || []).map((p) => ({ x: p.x, bas: p.p05 ?? p.p10, qb: p.p25, med: p.p50, qh: p.p75, haut: p.p95 ?? p.p90 }));
    const large = D.points?.[0]?.p05 != null ? "5 – 95 %" : "10 – 90 %";
    const x = d3.scaleLinear().domain(d3.extent(P, (p) => p.x)).range([0, l]);
    const y = d3.scaleLinear().domain([Math.min(0, d3.min(P, (p) => p.bas)), d3.max(P, (p) => p.haut)]).nice().range([hA, 0]);
    axes(c, g, x, y, l, hA, O);
    const aire = (a, b) => d3.area().x((p) => x(p.x)).y0((p) => y(p[a])).y1((p) => y(p[b])).curve(d3.curveMonotoneX);
    g.append("path").datum(P).attr("d", aire("bas", "haut")).style("fill", "var(--sequentiel)").style("fill-opacity", 0.14);
    if (P[0]?.qb != null) g.append("path").datum(P).attr("d", aire("qb", "qh")).style("fill", "var(--sequentiel)").style("fill-opacity", 0.26);
    g.append("path").datum(P).attr("d", d3.line().x((p) => x(p.x)).y((p) => y(p.med)).curve(d3.curveMonotoneX))
      .style("fill", "none").style("stroke", "var(--sequentiel)").style("stroke-width", 2);
    if (O.reference) g.append("path").datum(O.reference).attr("d", d3.line().x((p) => x(p.x)).y((p) => y(p.y)))
      .style("fill", "none").style("stroke", "var(--encre)").style("stroke-width", 1.4).style("stroke-dasharray", "4 3");
    const f = P[P.length - 1];
    if (f) {
      g.append("text").attr("class", "etiquette").attr("x", l + 8).attr("y", y(f.med) + 4).text("médiane");
      g.append("text").attr("class", "etiquette-douce").attr("x", l + 8).attr("y", y(f.haut) + 4).text(large);
      if (f.qh != null) g.append("text").attr("class", "etiquette-douce").attr("x", l + 8).attr("y", Math.min(y(f.qh) + 4, y(f.med) - 12)).text("25 – 75 %");
    }
    const reticule = g.append("line").attr("class", "repere").attr("y1", 0).attr("y2", hA).style("opacity", 0);
    g.append("rect").attr("width", l).attr("height", hA).style("fill", "transparent")
      .on("mousemove", (e) => {
        const p = P[d3.bisector((q) => q.x).center(P, x.invert(d3.pointer(e)[0]))]; if (!p) return;
        reticule.attr("x1", x(p.x)).attr("x2", x(p.x)).style("opacity", 1);
        montrerBulle(c, e, `<div class="meta">${O.axeX || "x"} ${fmt(p.x)}</div>médiane <b>${fmt(p.med)}</b>${O.unite ? " " + O.unite : ""}<div class="meta">${large} : ${fmt(p.bas)} à ${fmt(p.haut)}</div>`);
      })
      .on("mouseleave", () => { reticule.style("opacity", 0); cacherBulle(c); });
    remplirTableau(c, ["x", "bas", "P25", "médiane", "P75", "haut"], P.map((p) => [p.x, p.bas, p.qb ?? "—", p.med, p.qh ?? "—", p.haut]));
    c.legende.remove();
  };
  rendre();
  const stop = observerTaille(el, rendre, O);
  return { maj(d, o) { D = d; if (o) O = { ...O, ...o }; rendre(); }, detruire() { stop(); el.innerHTML = ""; } };
}

/**
 * Tornade (sensibilité) : barres triées par amplitude autour d'une valeur de base.
 * donnees : { base, barres: [{ nom, bas, haut, libelleBas?, libelleHaut? }] }
 * options : { unite, titre, axeX }
 */
export function tornade(el, donnees, options = {}) {
  let D = donnees, O = options;
  const rendre = () => {
    const barres = [...(D.barres || [])].sort((a, b) => Math.abs(b.haut - b.bas) - Math.abs(a.haut - a.bas));
    const hB = 30;
    const O2 = { ...O, hauteur: O.hauteur || barres.length * hB + 60 };
    const c = cadre(el, O2, "tornade");
    const d3 = c.d3, m = { ...c.marges, gauche: O.margeGauche || 170 }, L = c.largeur(), H = c.hauteur, l = L - m.gauche - m.droite, hA = H - m.haut - m.bas;
    c.svg.attr("width", L).attr("height", H).attr("viewBox", `0 0 ${L} ${H}`);
    const g = c.svg.append("g").attr("transform", `translate(${m.gauche},${m.haut})`);
    const ext = d3.extent([D.base, ...barres.flatMap((b) => [b.bas, b.haut])]);
    const x = d3.scaleLinear().domain(ext).nice().range([0, l]);
    const y = d3.scaleBand().domain(barres.map((b) => b.nom)).range([0, hA]).padding(0.28);
    g.append("g").attr("class", "grille").attr("transform", `translate(0,${hA})`).call(d3.axisBottom(x).ticks(5).tickSize(-hA).tickFormat(""));
    g.append("g").attr("class", "axe base").attr("transform", `translate(0,${hA})`).call(d3.axisBottom(x).ticks(5).tickSizeOuter(0).tickFormat((v) => fmt(v)));
    const lg = g.selectAll("g.b").data(barres).join("g").attr("class", "b").attr("transform", (b) => `translate(0,${y(b.nom)})`);
    lg.append("text").attr("class", "etiquette").attr("x", -12).attr("y", y.bandwidth() / 2 + 4).attr("text-anchor", "end").text((b) => b.nom);
    // Côté « valeur basse du paramètre » et « valeur haute » : deux teintes neutres distinctes + motif
    lg.append("rect").attr("x", (b) => x(Math.min(D.base, b.bas))).attr("width", (b) => Math.abs(x(b.bas) - x(D.base)))
      .attr("height", y.bandwidth()).attr("rx", 1.5).style("fill", "var(--serie-2)").style("fill-opacity", 0.8);
    lg.append("rect").attr("x", (b) => x(Math.min(D.base, b.haut))).attr("width", (b) => Math.abs(x(b.haut) - x(D.base)))
      .attr("height", y.bandwidth()).attr("rx", 1.5).style("fill", "var(--serie-1)").style("fill-opacity", 0.8);
    lg.append("rect").attr("x", (b) => x(Math.min(b.bas, b.haut))).attr("width", (b) => Math.abs(x(b.haut) - x(b.bas)) || 1)
      .attr("height", y.bandwidth() + 8).attr("y", -4).style("fill", "transparent")
      .on("mousemove", (e, b) => montrerBulle(c, e, `<b>${b.nom}</b><div>paramètre bas → ${fmt(b.bas)}</div><div>paramètre haut → ${fmt(b.haut)}</div><div class="meta">amplitude ${fmt(Math.abs(b.haut - b.bas))}${O.unite ? " " + O.unite : ""}</div>`))
      .on("mouseleave", () => cacherBulle(c));
    g.append("line").attr("x1", x(D.base)).attr("x2", x(D.base)).attr("y1", -6).attr("y2", hA).style("stroke", "var(--encre)").style("stroke-width", 1.2);
    g.append("text").attr("class", "etiquette-douce").attr("x", x(D.base)).attr("y", -8).attr("text-anchor", "middle").text(`base ${formatLecture(D.base)}`);
    c.legende.html(`<span><svg width="12" height="12"><rect width="12" height="12" style="fill:var(--serie-2)"/></svg>paramètre à sa valeur basse</span><span><svg width="12" height="12"><rect width="12" height="12" style="fill:var(--serie-1)"/></svg>paramètre à sa valeur haute</span>`);
    remplirTableau(c, ["paramètre", "résultat (bas)", "résultat (haut)", "amplitude"], barres.map((b) => [b.nom, b.bas, b.haut, Math.abs(b.haut - b.bas)]));
  };
  rendre();
  const stop = observerTaille(el, rendre, O);
  return { maj(d, o) { D = d; if (o) O = { ...O, ...o }; rendre(); }, detruire() { stop(); el.innerHTML = ""; } };
}

/**
 * Nuage de points.
 * donnees : { points: [{ x, y, libelle?, groupe? }] }
 * options : { axeX, axeY, titre, hauteur, etiquettes (bool), groupes: ["a","b"] (ordre fixe des couleurs) }
 */
export function nuage(el, donnees, options = {}) {
  let D = donnees, O = options;
  const rendre = () => {
    const c = cadre(el, O, "nuage");
    const d3 = c.d3, m = c.marges, L = c.largeur(), H = c.hauteur, l = L - m.gauche - m.droite, hA = H - m.haut - m.bas;
    c.svg.attr("width", L).attr("height", H).attr("viewBox", `0 0 ${L} ${H}`);
    const g = c.svg.append("g").attr("transform", `translate(${m.gauche},${m.haut})`);
    const P = D.points || [];
    const groupes = O.groupes || [...new Set(P.map((p) => p.groupe).filter((v) => v != null))];
    const coul = (p) => (p.groupe == null ? "var(--sequentiel)" : couleurSerie(Math.max(0, groupes.indexOf(p.groupe))));
    const marge = ([a, b]) => { const e = (b - a) * 0.08 || 1; return [a - e, b + e]; };
    const x = d3.scaleLinear().domain(marge(d3.extent(P, (p) => p.x))).nice().range([0, l]);
    const y = d3.scaleLinear().domain(marge(d3.extent(P, (p) => p.y))).nice().range([hA, 0]);
    axes(c, g, x, y, l, hA, O);
    const r = P.length > 400 ? 2.5 : 4.5;
    g.append("g").selectAll("circle").data(P).join("circle").attr("cx", (p) => x(p.x)).attr("cy", (p) => y(p.y)).attr("r", r)
      .style("fill", coul).style("fill-opacity", P.length > 400 ? 0.35 : 0.85).style("stroke", "var(--surface)").style("stroke-width", P.length > 400 ? 0 : 1.5)
      .on("mousemove", (e, p) => montrerBulle(c, e, `${p.libelle ? `<b>${p.libelle}</b><br>` : ""}${O.axeX || "x"} ${fmt(p.x)} · ${O.axeY || "y"} ${fmt(p.y)}`))
      .on("mouseleave", () => cacherBulle(c));
    if (O.etiquettes !== false && P.length <= 30) g.append("g").selectAll("text").data(P.filter((p) => p.libelle)).join("text")
      .attr("class", "etiquette-douce").attr("x", (p) => (x(p.x) > l - 90 ? x(p.x) - 7 : x(p.x) + 7)).attr("text-anchor", (p) => (x(p.x) > l - 90 ? "end" : "start")).attr("y", (p) => y(p.y) + 4).text((p) => p.libelle);
    if (groupes.length >= 2) c.legende.selectAll("span").data(groupes).join("span").html((gr, i) => `<svg width="10" height="10"><circle cx="5" cy="5" r="4.5" style="fill:${couleurSerie(i)}"/></svg>${gr}`);
    else c.legende.remove();
    remplirTableau(c, ["libellé", "x", "y", "groupe"], P.slice(0, 500).map((p) => [p.libelle || "", p.x, p.y, p.groupe ?? ""]));
  };
  rendre();
  const stop = observerTaille(el, rendre, O);
  return { maj(d, o) { D = d; if (o) O = { ...O, ...o }; rendre(); }, detruire() { stop(); el.innerHTML = ""; } };
}

/**
 * Répartition : barre empilée à 100 % (parts d'un tout). Pas de camembert.
 * donnees : { parts: [{ nom, valeur }] }  (ordre de saisie conservé, jamais trié « meilleur d'abord »)
 * options : { unite, titre, hauteur (barre), format }
 */
export function repartition(el, donnees, options = {}) {
  let D = donnees, O = options;
  const rendre = () => {
    const c = cadre(el, { ...O, hauteur: (O.hauteur || 28) + 34 }, "repartition");
    const d3 = c.d3, L = c.largeur(), hB = O.hauteur || 28;
    const parts = D.parts || [];
    const total = d3.sum(parts, (p) => p.valeur) || 1;
    c.svg.attr("width", L).attr("height", hB + 34).attr("viewBox", `0 0 ${L} ${hB + 34}`);
    let cumul = 0;
    const segs = parts.map((p, i) => { const s = { ...p, i, x0: cumul / total, x1: (cumul + p.valeur) / total }; cumul += p.valeur; return s; });
    const x = d3.scaleLinear().domain([0, 1]).range([0, L]);
    const g = c.svg.append("g");
    g.selectAll("rect").data(segs).join("rect").attr("x", (s) => x(s.x0) + (s.i ? 1 : 0)).attr("width", (s) => Math.max(0, x(s.x1) - x(s.x0) - (s.i ? 2 : 0)))
      .attr("height", hB).attr("rx", 1.5).style("fill", (s) => couleurSerie(s.i))
      .on("mousemove", (e, s) => montrerBulle(c, e, `<b>${s.nom}</b><div>${fmt(s.valeur)}${O.unite ? " " + O.unite : ""} · ${fmt((s.valeur / total) * 100, 1)} %</div>`))
      .on("mouseleave", () => cacherBulle(c));
    g.selectAll("text").data(segs.filter((s) => x(s.x1) - x(s.x0) > 64)).join("text").attr("class", "etiquette-douce")
      .attr("x", (s) => x(s.x0) + 2).attr("y", hB + 18).text((s) => `${s.nom} ${fmt((s.valeur / total) * 100, 0)} %`);
    c.legende.selectAll("span").data(segs).join("span").html((s) => `<svg width="10" height="10"><rect width="10" height="10" style="fill:${couleurSerie(s.i)}"/></svg>${s.nom}`);
    remplirTableau(c, ["part", "valeur", "%"], segs.map((s) => [s.nom, s.valeur, (s.valeur / total) * 100]));
  };
  rendre();
  const stop = observerTaille(el, rendre, O);
  return { maj(d, o) { D = d; if (o) O = { ...O, ...o }; rendre(); }, detruire() { stop(); el.innerHTML = ""; } };
}


/**
 * Cent futurs : grille 10 × 10 (fréquences naturelles plutôt que pourcentage nu).
 * donnees : { p, bas, haut }  (probabilité et intervalle, 0–1)
 * options : { libelleReussite, libelleEchec, titre }
 * Pleins : futurs en réussite même dans l'hypothèse basse ; cercles pointillés : zone d'incertitude
 * (entre la borne basse et la borne haute) ; vides : échecs même dans l'hypothèse haute.
 */
export function frequences(el, donnees, options = {}) {
  let D = donnees, O = options;
  const rendre = () => {
    const c = cadre(el, { ...O, hauteur: 1 }, "frequences");
    const d3 = c.d3;
    const kBas = Math.round((D.bas ?? D.p) * 100), kHaut = Math.round((D.haut ?? D.p) * 100);
    const cote = Math.min(22, Math.floor((c.largeur() - 8) / 10)), r = cote * 0.36, L = cote * 10 + 8, H = cote * 10 + 8;
    c.svg.attr("width", L).attr("height", H).attr("viewBox", `0 0 ${L} ${H}`).attr("aria-label",
      `${O.titre || "Cent futurs"} : entre ${kBas} et ${kHaut} sur 100`);
    const g = c.svg.append("g").attr("transform", "translate(4,4)");
    g.selectAll("circle").data(d3.range(100)).join("circle")
      .attr("cx", (i) => (i % 10) * cote + cote / 2).attr("cy", (i) => Math.floor(i / 10) * cote + cote / 2).attr("r", r)
      .attr("class", (i) => (i < kBas ? "plein" : i < kHaut ? "incertain" : "vide"));
    c.legende.html(`<span><svg width="12" height="12"><circle cx="6" cy="6" r="5" class="plein"/></svg>${O.libelleReussite || "réussite"}</span>`
      + (kHaut > kBas ? `<span><svg width="12" height="12"><circle cx="6" cy="6" r="4.5" class="incertain"/></svg>incertain (${kHaut - kBas})</span>` : "")
      + `<span><svg width="12" height="12"><circle cx="6" cy="6" r="4.5" class="vide"/></svg>${O.libelleEchec || "échec"}</span>`);
    remplirTableau(c, ["", "sur 100 futurs"], [["réussite (borne basse)", kBas], ["zone d'incertitude", kHaut - kBas], ["échec (borne haute)", 100 - kHaut]]);
  };
  rendre();
  const stop = observerTaille(el, rendre, O);
  return { maj(d, o) { D = d; if (o) O = { ...O, ...o }; rendre(); }, detruire() { stop(); el.innerHTML = ""; } };
}

/**
 * Écarts (haltères) : que devient une probabilité si chaque hypothèse était fausse ?
 * donnees : { reference (0–1), seuil (0–1, défaut 0,5), lignes: [{ nom, valeur (0–1), bascule?, statut? }] }
 * options : { titre, libelleReference, margeGauche }
 * Une ligne qui franchit le seuil est marquée « bascule » (texte + triangle, jamais la couleur seule).
 */
export function ecarts(el, donnees, options = {}) {
  let D = donnees, O = options;
  const rendre = () => {
    const lignes = [...(D.lignes || [])].sort((a, b) => Math.abs(b.valeur - D.reference) - Math.abs(a.valeur - D.reference));
    const hL = 30, O2 = { ...O, hauteur: O.hauteur || lignes.length * hL + 64 };
    const c = cadre(el, O2, "ecarts");
    const d3 = c.d3, m = { ...c.marges, gauche: O.margeGauche || 200, haut: 28, bas: 48 }, L = c.largeur(), H = c.hauteur, l = L - m.gauche - m.droite, hA = H - m.haut - m.bas;
    c.svg.attr("width", L).attr("height", H).attr("viewBox", `0 0 ${L} ${H}`);
    const g = c.svg.append("g").attr("transform", `translate(${m.gauche},${m.haut})`);
    const x = d3.scaleLinear().domain([0, 1]).range([0, l]);
    const y = d3.scaleBand().domain(lignes.map((d) => d.nom)).range([0, hA]).padding(0.3);
    const pc = (v) => fmt(v * 100, 0) + " %";
    g.append("g").attr("class", "grille").attr("transform", `translate(0,${hA})`).call(d3.axisBottom(x).ticks(5).tickSize(-hA).tickFormat(""));
    g.append("g").attr("class", "axe base").attr("transform", `translate(0,${hA})`).call(d3.axisBottom(x).ticks(l < 360 ? 3 : 5).tickSizeOuter(0).tickFormat(pc));
    const seuil = D.seuil ?? 0.5;
    g.append("line").attr("class", "repere").attr("x1", x(seuil)).attr("x2", x(seuil)).attr("y1", -6).attr("y2", hA);
    g.append("text").attr("class", "etiquette-douce").attr("x", x(seuil)).attr("y", hA + 32).attr("text-anchor", "middle").text(`seuil de conclusion ${pc(seuil)}`);
    g.append("line").attr("x1", x(D.reference)).attr("x2", x(D.reference)).attr("y1", -6).attr("y2", hA).style("stroke", "var(--encre)").style("stroke-width", 1.2);
    g.append("text").attr("class", "etiquette").attr("x", x(D.reference)).attr("y", -10).attr("text-anchor", "middle").text(`${O.libelleReference || "référence"} ${pc(D.reference)}`)
      .style("paint-order", "stroke").style("stroke", "var(--surface)").style("stroke-width", 4);
    const lg = g.selectAll("g.l").data(lignes).join("g").attr("class", (d) => "l" + (d.bascule ? " bascule" : "")).attr("transform", (d) => `translate(0,${y(d.nom) + y.bandwidth() / 2})`);
    lg.append("text").attr("class", "etiquette").attr("x", -12).attr("y", 4).attr("text-anchor", "end").text((d) => (d.bascule ? "▲ " : "") + d.nom);
    lg.append("line").attr("x1", x(D.reference)).attr("x2", (d) => x(d.valeur)).style("stroke", "var(--neutre-graphe)").style("stroke-width", 2);
    lg.append("circle").attr("cx", (d) => x(d.valeur)).attr("r", 5.5).attr("class", "point");
    // Valeur écrite du côté opposé à la référence, sauf si la place manque (alors sous le point)
    const gauche = (d) => d.valeur < D.reference && x(d.valeur) > 120;
    const dessous = (d) => d.valeur < D.reference && !gauche(d);
    lg.append("text").attr("class", "etiquette-douce").attr("x", (d) => x(d.valeur) + (dessous(d) ? 0 : gauche(d) ? -10 : 10)).attr("y", (d) => (dessous(d) ? 17 : 4))
      .attr("text-anchor", (d) => (dessous(d) ? "middle" : gauche(d) ? "end" : "start")).style("paint-order", "stroke").style("stroke", "var(--surface)").style("stroke-width", 3).text((d) => pc(d.valeur) + (d.bascule ? " · bascule" : ""));
    lg.append("rect").attr("x", 0).attr("width", l).attr("y", -y.bandwidth() / 2).attr("height", y.bandwidth()).style("fill", "transparent")
      .on("mousemove", (e, d) => montrerBulle(c, e, `<b>${d.nom}</b><div>si elle était fausse : ${pc(d.valeur)}</div><div class="meta">écart ${d.valeur >= D.reference ? "+" : "−"}${fmt(Math.abs(d.valeur - D.reference) * 100, 0)} points${d.bascule ? " · fait basculer la conclusion" : ""}</div>`))
      .on("mouseleave", () => cacherBulle(c));
    c.legende.html(`<span><svg width="12" height="12"><circle cx="6" cy="6" r="5" class="point"/></svg>probabilité si l'hypothèse était fausse</span><span>▲ fait basculer la conclusion (franchit le seuil)</span>`);
    remplirTableau(c, ["hypothèse", "si fausse (%)", "écart (points)", "bascule"], lignes.map((d) => [d.nom, d.valeur * 100, (d.valeur - D.reference) * 100, d.bascule ? "oui" : "non"]));
  };
  rendre();
  const stop = observerTaille(el, rendre, O);
  return { maj(d, o) { D = d; if (o) O = { ...O, ...o }; rendre(); }, detruire() { stop(); el.innerHTML = ""; } };
}
