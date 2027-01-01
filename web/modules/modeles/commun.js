// Outils communs des expériences Mental Models : hasard reproductible, curseurs,
// graphiques D3 minimalistes. Aucune dépendance externe (D3 est global).

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
export function aleatoire(graine) {
  let a = graine >>> 0;
  const suivant = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let reserve = null;
  suivant.normale = (moy = 0, et = 1) => {
    if (reserve !== null) { const z = reserve; reserve = null; return moy + et * z; }
    let u = 0, v = 0;
    while (u === 0) u = suivant();
    v = suivant();
    const r = Math.sqrt(-2 * Math.log(u));
    reserve = r * Math.sin(2 * Math.PI * v);
    return moy + et * r * Math.cos(2 * Math.PI * v);
  };
  return suivant;
}

export const fmt = (x, d = 1) => Number(x).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (x, d = 1) => fmt(100 * x, d) + " %";

/** Crée un élément DOM : el("div", {class: "x"}, enfants...). */
export function el(balise, attrs = {}, ...enfants) {
  const n = document.createElement(balise);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "html") n.innerHTML = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const e of enfants.flat()) if (e !== null && e !== undefined && e !== false) n.append(e instanceof Node ? e : String(e));
  return n;
}

/** Curseur étiqueté : renvoie {noeud, valeur()} ; appelle surChangement(valeur). */
export function curseur({ libelle, min, max, pas = 1, valeur, format = (v) => v, aide, surChangement }) {
  const sortie = el("output", {}, format(valeur));
  const entree = el("input", { type: "range", min, max, step: pas, value: valeur, "aria-label": libelle });
  entree.addEventListener("input", () => { sortie.textContent = format(+entree.value); surChangement?.(+entree.value); });
  const noeud = el("label", { class: "mm-curseur" },
    el("span", { class: "mm-curseur-tete" }, el("span", {}, libelle), sortie), entree,
    aide ? el("span", { class: "mm-aide" }, aide) : null);
  return { noeud, valeur: () => +entree.value, fixer: (v) => { entree.value = v; sortie.textContent = format(v); } };
}

/** Bloc « graine » : affiche la graine, permet de la changer (reproductibilité, contrat §0.7). */
export function blocGraine(graine, surChangement) {
  const champ = el("input", { type: "number", value: graine, min: 0, step: 1, "aria-label": "Graine du tirage" });
  champ.addEventListener("change", () => surChangement(Math.max(0, Math.floor(+champ.value || 0))));
  const nouveau = el("button", { type: "button", class: "mm-bouton-discret", onclick: () => {
    const g = Math.floor(Math.random() * 1e6); champ.value = g; surChangement(g);
  } }, "Autre tirage");
  return el("div", { class: "mm-graine" }, el("span", {}, "Graine"), champ, nouveau,
    el("span", { class: "mm-aide" }, "Même graine, même résultat."));
}

/** Rappel des hypothèses et limites d'une expérience (contrat §2 : aucune fausse précision). */
export function blocHypotheses(hypotheses, limites = []) {
  return el("details", { class: "mm-hypotheses" },
    el("summary", {}, "Hypothèses et limites de ce modèle"),
    el("ul", {}, hypotheses.map((h) => el("li", {}, h))),
    limites.length ? el("ul", { class: "mm-hyp-limites" }, limites.map((h) => el("li", {}, h))) : null);
}

/**
 * Graphique en lignes. series: [{nom, points:[[x,y],...], classe, pointille}]
 * options: {largeur, hauteur, xLibelle, yLibelle, yMin, yMax, xMin, xMax, log, marques:[{x, libelle}]}
 */
export function graphiqueLignes(conteneur, options = {}) {
  const L = options.largeur || 560, H = options.hauteur || 300;
  const m = { h: 28, d: 16, b: 38, g: 48 };
  const svg = d3.select(conteneur).append("svg").attr("viewBox", `0 0 ${L} ${H}`).attr("class", "mm-graphique")
    .attr("role", "img").attr("aria-label", options.titre || "graphique");
  const gAxeX = svg.append("g").attr("class", "mm-axe").attr("transform", `translate(0,${H - m.b})`);
  const gAxeY = svg.append("g").attr("class", "mm-axe").attr("transform", `translate(${m.g},0)`);
  const gMarques = svg.append("g");
  const gLignes = svg.append("g");
  const legende = d3.select(conteneur).append("div").attr("class", "mm-legende-html");
  svg.append("text").attr("class", "mm-axe-titre").attr("x", L - m.d).attr("y", H - 6).attr("text-anchor", "end").text(options.xLibelle || "");
  svg.append("text").attr("class", "mm-axe-titre").attr("x", 4).attr("y", 12).text(options.yLibelle || "");

  function maj(series, opt = {}) {
    const o = { ...options, ...opt };
    const tous = series.flatMap((s) => s.points);
    const xs = d3.extent(tous, (p) => p[0]);
    const ys = d3.extent(tous, (p) => p[1]);
    const x = d3.scaleLinear().domain([o.xMin ?? xs[0], o.xMax ?? xs[1]]).range([m.g, L - m.d]);
    const y = (o.log ? d3.scaleLog().clamp(true) : d3.scaleLinear())
      .domain([o.yMin ?? (o.log ? Math.max(1e-3, ys[0]) : Math.min(0, ys[0])), o.yMax ?? (ys[1] * 1.05 || 1)])
      .range([H - m.b, m.h]).nice();
    gAxeX.call(d3.axisBottom(x).ticks(6).tickFormat((v) => fmt(v, 0)));
    gAxeY.call(o.log ? d3.axisLeft(y).ticks(5, "~s") : d3.axisLeft(y).ticks(5).tickFormat((v) => fmt(v, Math.abs(v) < 10 && v % 1 ? 1 : 0)));
    const ligne = d3.line().x((p) => x(p[0])).y((p) => y(o.log ? Math.max(p[1], 1e-3) : p[1]));
    gLignes.selectAll("path").data(series).join("path")
      .attr("class", (s, i) => `mm-ligne mm-serie-${i} ${s.classe || ""}`)
      .attr("stroke-dasharray", (s) => (s.pointille ? "5 4" : null))
      .attr("d", (s) => ligne(s.points));
    gMarques.selectAll("g").data(o.marques || []).join((e) => {
      const g = e.append("g").attr("class", "mm-marque");
      g.append("line"); g.append("text");
      return g;
    }).each(function (mq) {
      const g = d3.select(this);
      g.select("line").attr("x1", x(mq.x)).attr("x2", x(mq.x)).attr("y1", m.h).attr("y2", H - m.b);
      g.select("text").attr("x", x(mq.x) + 4).attr("y", m.h + 10 + (mq.decalage || 0)).text(mq.libelle || "");
    });
    legende.selectAll("span").data(series.filter((s) => s.nom)).join("span")
      .html((s) => `<svg width="22" height="8"><line x1="0" x2="22" y1="4" y2="4" class="mm-ligne mm-serie-${series.indexOf(s)} ${s.classe || ""}" ${s.pointille ? 'stroke-dasharray="5 4"' : ""}/></svg>${s.nom.replace(/</g, "&lt;")}`);
    return { x, y };
  }
  return { svg, maj, detruire: () => { svg.remove(); legende.remove(); } };
}

/** Diagramme en barres horizontales simple. donnees: [{libelle, valeur, classe}] */
export function barres(conteneur, donnees, { largeur = 560, unite = "", format = (v) => fmt(v, 1), max } = {}) {
  const hLigne = 34, g = 190, H = donnees.length * hLigne + 24;
  const svg = d3.select(conteneur).append("svg").attr("viewBox", `0 0 ${largeur} ${H}`).attr("class", "mm-graphique");
  const vmax = max ?? d3.max(donnees, (d) => Math.abs(d.valeur)) ?? 1;
  const x = d3.scaleLinear().domain([Math.min(0, d3.min(donnees, (d) => d.valeur)), vmax || 1]).range([g, largeur - 60]);
  const ligne = svg.selectAll("g").data(donnees).join("g").attr("transform", (d, i) => `translate(0,${i * hLigne + 6})`);
  ligne.append("text").attr("class", "mm-barre-libelle").attr("x", g - 10).attr("y", 18).attr("text-anchor", "end").text((d) => d.libelle);
  ligne.append("rect").attr("class", (d) => `mm-barre ${d.classe || ""}`).attr("x", (d) => x(Math.min(0, d.valeur))).attr("y", 4)
    .attr("height", hLigne - 12).attr("width", (d) => Math.max(1, Math.abs(x(d.valeur) - x(0)))).attr("rx", 3);
  ligne.append("text").attr("class", "mm-barre-valeur").attr("x", (d) => x(Math.max(0, d.valeur)) + 6).attr("y", 18).text((d) => format(d.valeur));
  if (unite) svg.append("text").attr("class", "mm-axe-titre").attr("x", largeur - 4).attr("y", H - 2).attr("text-anchor", "end").text(unite);
  return { svg, detruire: () => svg.remove() };
}

/** Panneau de chiffres clés : [{libelle, valeur, note}] */
export function chiffres(items) {
  return el("dl", { class: "mm-chiffres" }, items.map((it) =>
    el("div", { class: `mm-chiffre ${it.classe || ""}` }, el("dt", {}, it.libelle), el("dd", {}, it.valeur),
      it.note ? el("span", { class: "mm-aide" }, it.note) : null)));
}
