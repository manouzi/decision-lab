// System Mapper — canevas de carte de système (SVG + D3 v7 global).
// Propriété : direction artistique. Contrat : CONTRATS §4 (données) et §7 (export).
//
//   monterCarte(el, carte, { lectureSeule, surSelection, surChangement, surligner, mode, typeNouveau })
//     surligner : [ids de liens] à mettre en évidence (ex. une boucle) ; le reste s'estompe.
//     → { maj(carte), analyse(reponse|null), surligner(ids|null), selectionner(sel), mode(m, type), ajuster(),
//         zoomer(facteur), focaliser(id|null), supprimerSelection(), obtenir(), detruire() }
//
// sel = null | { genre: "noeud"|"lien", id }
// Zoom sémantique : niveau 1 (vue globale : groupes et nœuds importants), niveau 2
// (composants et relations, polarités), niveau 3 (détail : descriptions, délais, valeurs).
// Un lien dessiné n'est pas une preuve de causalité : le trait dit l'étaiement déclaré.

export const TYPES_NOEUDS = {
  composant: "Composant", acteur: "Acteur", ressource: "Ressource", variable: "Variable",
  objectif: "Objectif", contrainte: "Contrainte", evenement: "Événement", stock: "Stock", flux: "Flux",
};
export const TYPES_LIENS = { causal: "Causal", dependance: "Dépendance", flux: "Flux", influence: "Influence" };
export const STATUTS_NOEUDS = ["fait", "observation", "hypothese", "intuition"];
export const STATUTS_LIENS = ["demontre", "incertain"];
export const INTENSITES = ["faible", "moyenne", "forte"];
export const UNITES_DELAI = ["jours", "semaines", "mois", "années"];

let compteurId = 0;
const nouvelId = (prefixe, existants) => {
  let id;
  do { id = prefixe + Date.now().toString(36).slice(-4) + (compteurId++).toString(36); } while (existants.has(id));
  return id;
};

/** Normalise une carte (tolère des champs manquants) sans perdre les champs inconnus. */
export function normaliser(carte) {
  const c = { titre: "", dossier: null, fictif: false, noeuds: [], liens: [], ...(carte || {}) };
  c.noeuds = (Array.isArray(c.noeuds) ? c.noeuds : []).map((n, i) => ({
    description: "", statut: "hypothese", x: (i % 5) * 220, y: Math.floor(i / 5) * 140, groupe: null, unite: null, valeur: null, proprietes: {},
    ...n, id: String(n.id ?? "n" + i), type: TYPES_NOEUDS[n.type] ? n.type : "variable", libelle: n.libelle ?? "Sans nom",
  }));
  const ids = new Set(c.noeuds.map((n) => n.id));
  c.liens = (Array.isArray(c.liens) ? c.liens : []).filter((l) => ids.has(String(l.source)) && ids.has(String(l.cible))).map((l, i) => ({
    type: "causal", polarite: null, intensite: "moyenne", delai: null, hypothese: "", confiance: "faible", statut: "incertain", justification: "", source_ref: null,
    ...l, id: String(l.id ?? "l" + i), source: String(l.source), cible: String(l.cible),
  }));
  return c;
}

// ───────── Géométrie ─────────
let ctxMesure = null;
function largeurTexte(t, police = "500 15px 'IBM Plex Sans'") {
  ctxMesure = ctxMesure || document.createElement("canvas").getContext("2d");
  ctxMesure.font = police;
  return ctxMesure.measureText(t).width;
}
function couper(libelle, max = 170) {
  const mots = String(libelle).split(/\s+/);
  const lignes = [""];
  for (const m of mots) {
    const essai = lignes[lignes.length - 1] ? lignes[lignes.length - 1] + " " + m : m;
    if (largeurTexte(essai) <= max || !lignes[lignes.length - 1]) lignes[lignes.length - 1] = essai;
    else lignes.push(m);
  }
  if (lignes.length > 2) { lignes.length = 2; lignes[1] = lignes[1].replace(/\s*\S*$/, "") + "…"; }
  return lignes;
}
function dimensions(n) {
  const lignes = couper(n.libelle);
  const w = Math.max(96, Math.min(220, Math.max(...lignes.map((l) => largeurTexte(l))) + 46));
  const h = lignes.length > 1 ? 56 : 40;
  return { w, h, lignes };
}
/** Point du bord du rectangle (cx, cy, w, h) dans la direction de (px, py). */
function bord(cx, cy, w, h, px, py, marge = 4) {
  const dx = px - cx, dy = py - cy;
  if (!dx && !dy) return [cx, cy];
  const sx = (w / 2 + marge) / Math.abs(dx || 1e-9), sy = (h / 2 + marge) / Math.abs(dy || 1e-9);
  const s = Math.min(sx, sy);
  return [cx + dx * s, cy + dy * s];
}
const bezier = (p0, c, p1, t) => [(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]];
const tangente = (p0, c, p1, t) => { const x = 2 * (1 - t) * (c[0] - p0[0]) + 2 * t * (p1[0] - c[0]), y = 2 * (1 - t) * (c[1] - p0[1]) + 2 * t * (p1[1] - c[1]); const n = Math.hypot(x, y) || 1; return [x / n, y / n]; };

function formeNoeud(type, w, h) {
  const x = -w / 2, y = -h / 2;
  switch (type) {
    case "acteur": return `M${x + h / 2},${y} H${-x - h / 2} A${h / 2},${h / 2} 0 0 1 ${-x - h / 2},${-y} H${x + h / 2} A${h / 2},${h / 2} 0 0 1 ${x + h / 2},${y} Z`;
    case "ressource": { const p = 12; return `M${x + p},${y} H${-x - p} L${-x},0 L${-x - p},${-y} H${x + p} L${x},0 Z`; }
    case "evenement": { const p = 9; return `M${x + p},${y} H${-x - p} L${-x},${y + p} V${-y - p} L${-x - p},${-y} H${x + p} L${x},${-y - p} V${y + p} Z`; }
    case "flux": return `M${x + h / 2},${y} H${-x - h / 2} A${h / 2},${h / 2} 0 0 1 ${-x - h / 2},${-y} H${x + h / 2} A${h / 2},${h / 2} 0 0 1 ${x + h / 2},${y} Z`;
    case "variable": { const r = 8; return `M${x + r},${y} H${-x - r} Q${-x},${y} ${-x},${y + r} V${-y - r} Q${-x},${-y} ${-x - r},${-y} H${x + r} Q${x},${-y} ${x},${-y - r} V${y + r} Q${x},${y} ${x + r},${y} Z`; }
    default: return `M${x},${y} H${-x} V${-y} H${x} Z`;
  }
}
const GLYPHES_STATUT = {
  fait: (s) => `<rect x="-4" y="-4" width="8" height="8" style="fill:${s}"/>`,
  observation: (s) => `<circle r="4" style="fill:${s}"/>`,
  hypothese: (s) => `<path d="M0,-4.6 L4.6,0 L0,4.6 L-4.6,0 Z" style="fill:none;stroke:${s};stroke-width:1.5"/>`,
  intuition: (s) => `<circle r="3.8" style="fill:none;stroke:${s};stroke-width:1.5;stroke-dasharray:1.4 1.8"/>`,
};
const TIRET_NOEUD = { fait: null, observation: null, hypothese: "6 4", intuition: "1.5 3.5" };
const EPAISSEUR_NOEUD = { fait: 1.8, observation: 1.2, hypothese: 1.3, intuition: 1.3 };
const EPAISSEUR_LIEN = { faible: 1.2, moyenne: 1.9, forte: 2.8 };

function libelleDelai(d) {
  if (!d || d.valeur == null || d.valeur === "") return "";
  const u = { jours: "j", semaines: "sem.", mois: "mois", "années": "ans", annees: "ans" }[d.unite] || d.unite || "";
  return `${d.valeur} ${u}`.trim();
}

// Feuille de style de la carte : injectée une fois, pour que monterCarte fonctionne
// depuis n'importe quel module (parcours intégré, dossier…).
function assurerStyle() {
  if (document.querySelector("link[data-carte-css]")) return;
  const l = document.createElement("link");
  l.rel = "stylesheet"; l.href = "/web/modules/carte/carte.css"; l.dataset.carteCss = "";
  document.head.appendChild(l);
}

// ───────── Montage ─────────
export function monterCarte(el, carteInitiale, options = {}) {
  const d3 = window.d3;
  assurerStyle();
  let carte = normaliser(carteInitiale);
  let sel = null, focus = null, analyseCourante = null, boucleSurlignee = null;
  let mode = options.mode || "selection", typeNouveau = options.typeNouveau || "variable";
  const lectureSeule = !!options.lectureSeule;
  // Sous SEUIL_GLOBAL, les libellés descendraient sous 11 px à l'écran : on passe en vue globale,
  // qui masque les nœuds secondaires plutôt que de rétrécir le texte.
  const SEUIL_GLOBAL = 0.6;
  let k = 1, niveau = 2, interagi = false;

  el.innerHTML = "";
  el.classList.add("carte-canevas");
  if (lectureSeule) el.classList.add("carte-lecture");
  const svg = d3.select(el).append("svg").attr("class", "carte-svg").attr("role", "application")
    .attr("aria-label", "Carte de système : glisser pour déplacer la vue, molette pour zoomer");
  const defs = svg.append("defs");
  const uid = "c" + Math.random().toString(36).slice(2, 7);
  [["fleche", "var(--encre)"], ["fleche-incertain", "var(--encre-2)"], ["fleche-sel", "var(--accent)"], ["fleche-boucle", "var(--accent-2)"]].forEach(([id, c]) =>
    defs.append("marker").attr("id", `${uid}-${id}`).attr("viewBox", "0 0 10 10").attr("refX", 9).attr("refY", 5)
      .attr("markerWidth", 7).attr("markerHeight", 7).attr("markerUnits", "userSpaceOnUse").attr("orient", "auto-start-reverse")
      .attr("overflow", "visible")
      .append("path").attr("d", "M0,0.5 L10,5 L0,9.5 L2.5,5 Z").style("fill", c));
  defs.append("marker").attr("id", `${uid}-ouverte`).attr("viewBox", "0 0 10 10").attr("refX", 9).attr("refY", 5)
    .attr("markerWidth", 8).attr("markerHeight", 8).attr("markerUnits", "userSpaceOnUse").attr("orient", "auto")
    .append("path").attr("d", "M1,1 L9,5 L1,9").style("fill", "none").style("stroke", "var(--encre-2)").style("stroke-width", 1.4);
  const motif = defs.append("pattern").attr("id", `${uid}-hachures`).attr("width", 5).attr("height", 5).attr("patternUnits", "userSpaceOnUse").attr("patternTransform", "rotate(45)");
  motif.append("line").attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", 5).style("stroke", "var(--encre-2)").style("stroke-width", 1.4);
  const grille = defs.append("pattern").attr("id", `${uid}-grille`).attr("width", 40).attr("height", 40).attr("patternUnits", "userSpaceOnUse");
  grille.append("circle").attr("cx", 1).attr("cy", 1).attr("r", 0.9).style("fill", "var(--trait)");

  const fond = svg.append("rect").attr("class", "carte-fond").attr("width", "100%").attr("height", "100%").style("fill", "transparent");
  const monde = svg.append("g").attr("class", "carte-monde");
  const papier = monde.append("rect").attr("x", -5000).attr("y", -5000).attr("width", 10000).attr("height", 10000).style("fill", `url(#${uid}-grille)`).style("pointer-events", "none");
  const couchGroupes = monde.append("g").attr("class", "carte-groupes");
  const coucheBoucles = monde.append("g").attr("class", "carte-boucles");
  const coucheLiens = monde.append("g").attr("class", "carte-liens");
  const coucheNoeuds = monde.append("g").attr("class", "carte-noeuds");
  const coucheEtiquettesBoucles = monde.append("g").attr("class", "carte-etiquettes-boucles");
  const temporaire = monde.append("path").attr("class", "carte-temporaire").style("display", "none");

  // ───── Zoom ─────
  const zoom = d3.zoom().scaleExtent([0.15, 4]).filter((e) => (e.type === "wheel" || !e.button) && !e.target.closest?.(".noeud") && !e.dblclick)
    .on("zoom", (e) => {
      if (e.sourceEvent) interagi = true;
      monde.attr("transform", e.transform);
      k = e.transform.k;
      svg.style("--k", k);
      const n = k < SEUIL_GLOBAL ? 1 : k < 1.45 ? 2 : 3;
      if (n !== niveau) { niveau = n; svg.attr("data-niveau", niveau); rendreEtiquettesBoucles(); rendreGroupes(); }
      el.dispatchEvent(new CustomEvent("carte-zoom", { detail: { k, niveau } }));
    });
  svg.call(zoom).on("dblclick.zoom", null);
  svg.attr("data-niveau", niveau).attr("data-mode", mode);

  const propre = () => { const c = structuredClone(carte); c.noeuds.forEach((n) => { for (const cle of Object.keys(n)) if (cle.startsWith("_")) delete n[cle]; }); return c; };
  const emettre = (type) => options.surChangement && options.surChangement(propre(), { type });
  const choisir = (s) => { sel = s; rendre(); options.surSelection && options.surSelection(s); };
  const parId = () => new Map(carte.noeuds.map((n) => [n.id, n]));

  // ───── Création au clic (mode nœud) ou double-clic sur le fond ─────
  function creerNoeud(evt) {
    if (lectureSeule) return;
    const [x, y] = d3.zoomTransform(svg.node()).invert(d3.pointer(evt, svg.node()));
    const ids = new Set(carte.noeuds.map((n) => n.id));
    const n = { id: nouvelId("n", ids), type: typeNouveau, libelle: TYPES_NOEUDS[typeNouveau] + " " + (carte.noeuds.length + 1), description: "", statut: "hypothese",
      x: Math.round(x), y: Math.round(y), groupe: null, unite: null, valeur: null, proprietes: {} };
    carte.noeuds.push(n);
    emettre("ajout-noeud");
    choisir({ genre: "noeud", id: n.id, nouveau: true });
  }
  fond.on("click", (e) => { if (mode === "noeud") creerNoeud(e); else if (sel) choisir(null); });
  fond.on("dblclick", (e) => { if (mode === "selection") creerNoeud(e); });
  monde.on("click", (e) => { if (e.target === papier.node()) fond.dispatch("click"); });

  // ───── Glisser : déplacer (mode sélection) ou relier (mode lien, ou Maj) ─────
  let liaison = null;
  const drag = d3.drag()
    .filter((e) => !e.button && !lectureSeule)
    .on("start", function (e, n) {
      if (mode === "lien" || e.sourceEvent.shiftKey) { liaison = { source: n }; temporaire.style("display", null); }
      else { liaison = null; n._bouge = false; d3.select(this).raise().classed("deplace", true); }
    })
    .on("drag", function (e, n) {
      if (liaison) {
        const [px, py] = [e.x, e.y];
        const a = bord(n.x, n.y, n._w, n._h, px, py, 2);
        temporaire.attr("d", `M${a[0]},${a[1]} L${px},${py}`);
        const cible = cibleSous(e.sourceEvent);
        coucheNoeuds.selectAll("g.noeud").classed("cible", (m) => cible && m.id === cible.id && m.id !== n.id);
      } else {
        n.x = Math.round(e.x); n.y = Math.round(e.y); n._bouge = true;
        d3.select(this).attr("transform", `translate(${n.x},${n.y})`);
        rendreLiens(); rendreBoucles(); rendreGroupes(); rendreEtiquettesBoucles();
      }
    })
    .on("end", function (e, n) {
      if (liaison) {
        temporaire.style("display", "none");
        coucheNoeuds.selectAll("g.noeud").classed("cible", false);
        const cible = cibleSous(e.sourceEvent);
        if (cible && cible.id !== n.id) {
          const ids = new Set(carte.liens.map((l) => l.id));
          const l = { id: nouvelId("l", ids), source: n.id, cible: cible.id, type: "causal", polarite: 1, intensite: "moyenne", delai: null,
            hypothese: "", confiance: "faible", statut: "incertain", justification: "", source_ref: null };
          carte.liens.push(l);
          emettre("ajout-lien");
          choisir({ genre: "lien", id: l.id, nouveau: true });
        }
        liaison = null;
      } else {
        d3.select(this).classed("deplace", false);
        if (n._bouge) { n._bouge = false; emettre("deplacement"); }
      }
    });
  function cibleSous(evt) {
    const src = evt.changedTouches ? evt.changedTouches[0] : evt;
    const elt = document.elementFromPoint(src.clientX, src.clientY);
    const g = elt && elt.closest && elt.closest("g.noeud");
    return g ? d3.select(g).datum() : null;
  }

  // ───── Rendu ─────
  function rendre() {
    carte.noeuds.forEach((n) => { const d = dimensions(n); n._w = d.w; n._h = d.h; n._lignes = d.lignes; });
    rendreNoeuds(); rendreLiens(); rendreBoucles(); rendreGroupes(); rendreEtiquettesBoucles(); appliquerFocus();
  }

  function degre() {
    const m = new Map();
    carte.liens.forEach((l) => { m.set(l.source, (m.get(l.source) || 0) + 1); m.set(l.cible, (m.get(l.cible) || 0) + 1); });
    return m;
  }

  function rendreNoeuds() {
    const deg = degre();
    // Seuls les trois premiers candidats sont marqués sur la carte (la liste complète est dans le panneau)
    const listeLevier = new Set((analyseCourante?.leviers || []).slice(0, 3).map((x) => x.noeud));
    const listeGoulot = new Set((analyseCourante?.goulots || []).slice(0, 3).map((x) => x.noeud));
    const g = coucheNoeuds.selectAll("g.noeud").data(carte.noeuds, (n) => n.id).join((entree) => {
      const e = entree.append("g").attr("class", "noeud").attr("tabindex", 0);
      e.append("path").attr("class", "halo");
      e.append("path").attr("class", "forme");
      e.append("rect").attr("class", "hachures");
      e.append("path").attr("class", "double");
      e.append("g").attr("class", "glyphe");
      e.append("text").attr("class", "libelle");
      e.append("text").attr("class", "type-noeud");
      e.append("text").attr("class", "detail");
      e.append("g").attr("class", "marques");
      e.append("title");
      return e;
    });
    g.attr("transform", (n) => `translate(${n.x},${n.y})`)
      .attr("data-type", (n) => n.type).attr("data-statut", (n) => n.statut)
      .classed("selection", (n) => sel && sel.genre === "noeud" && sel.id === n.id)
      .classed("important", (n) => (deg.get(n.id) || 0) >= 3 || n.type === "objectif" || listeLevier.has(n.id))
      .attr("aria-label", (n) => `${TYPES_NOEUDS[n.type]} : ${n.libelle}`);
    g.select("path.halo").attr("d", (n) => formeNoeud(n.type, n._w + 10, n._h + 10));
    g.select("path.forme").attr("d", (n) => formeNoeud(n.type, n._w, n._h))
      .style("stroke-dasharray", (n) => TIRET_NOEUD[n.statut] || null)
      .style("stroke-width", (n) => (n.type === "stock" ? 2.8 : EPAISSEUR_NOEUD[n.statut] || 1.2));
    g.select("rect.hachures").style("display", (n) => (n.type === "contrainte" ? null : "none"))
      .attr("x", (n) => -n._w / 2).attr("y", (n) => -n._h / 2).attr("width", 9).attr("height", (n) => n._h).style("fill", `url(#${uid}-hachures)`);
    g.select("path.double").style("display", (n) => (n.type === "objectif" ? null : "none")).attr("d", (n) => formeNoeud("composant", n._w - 7, n._h - 7));
    g.select("g.glyphe").attr("transform", (n) => `translate(${-n._w / 2 + (n.type === "contrainte" ? 20 : n.type === "acteur" || n.type === "flux" ? 18 : 14)},0)`)
      .html((n) => (GLYPHES_STATUT[n.statut] || GLYPHES_STATUT.hypothese)(`var(--st-${n.statut || "hypothese"})`));
    g.select("text.libelle").attr("x", (n) => -n._w / 2 + (n.type === "contrainte" ? 30 : n.type === "acteur" || n.type === "flux" ? 28 : 24))
      .attr("y", (n) => (n._lignes.length > 1 ? -4 : 5))
      .each(function (n) {
        const t = d3.select(this); t.selectAll("tspan").remove();
        n._lignes.forEach((l, i) => t.append("tspan").attr("x", t.attr("x")).attr("dy", i ? "1.2em" : 0).text(l));
      });
    g.select("text.type-noeud").attr("x", (n) => -n._w / 2).attr("y", (n) => -n._h / 2 - 6)
      .text((n) => TYPES_NOEUDS[n.type].toUpperCase() + (n.groupe ? " · " + n.groupe : ""));
    g.select("text.detail").attr("x", (n) => -n._w / 2).attr("y", (n) => n._h / 2 + 15)
      .text((n) => {
        const v = n.valeur != null && n.valeur !== "" ? `${n.valeur}${n.unite ? " " + n.unite : ""}` : "";
        const d = n.description ? (n.description.length > 48 ? n.description.slice(0, 46) + "…" : n.description) : "";
        return [v, d].filter(Boolean).join(" · ");
      });
    g.select("g.marques").attr("transform", (n) => `translate(${n._w / 2 - 4},${-n._h / 2 - 4})`)
      .html((n) => (listeLevier.has(n.id) ? `<g><circle r="8" class="marque-levier"/><text class="marque-texte" y="3.5">L</text></g>` : "")
        + (listeGoulot.has(n.id) ? `<g transform="translate(-19,0)"><circle r="8" class="marque-goulot"/><text class="marque-texte" y="3.5">G</text></g>` : ""));
    g.select("title").text((n) => `${TYPES_NOEUDS[n.type]} — ${n.libelle}${n.description ? "\n" + n.description : ""}`);
    if (!lectureSeule) g.call(drag); else g.on(".drag", null);
    g.on("click", (e, n) => { e.stopPropagation(); if (mode === "noeud") { choisir({ genre: "noeud", id: n.id }); return; } choisir({ genre: "noeud", id: n.id }); })
      .on("dblclick", (e, n) => { e.stopPropagation(); focaliser(focus === n.id ? null : n.id); })
      .on("keydown", (e, n) => { if (e.key === "Enter") choisir({ genre: "noeud", id: n.id }); });
  }

  function geometrieLien(l, noeuds) {
    const a = noeuds.get(l.source), b = noeuds.get(l.cible);
    if (!a || !b) return null;
    const inverse = carte.liens.some((m) => m.source === l.cible && m.cible === l.source);
    const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 1;
    const courbure = inverse ? 0.22 : 0.12;
    const c = [(a.x + b.x) / 2 - (dy / dist) * dist * courbure, (a.y + b.y) / 2 + (dx / dist) * dist * courbure];
    const p0 = bord(a.x, a.y, a._w, a._h, c[0], c[1], 3);
    const p1 = bord(b.x, b.y, b._w, b._h, c[0], c[1], 6);
    return { p0, c, p1 };
  }

  // Repères posés sur les liens (polarités, délais) : obstacles pour les étiquettes de boucle.
  const reperesLiens = [];
  function rendreLiens() {
    reperesLiens.length = 0;
    const noeuds = parId();
    const dansBoucle = boucleSurlignee ? new Set(boucleSurlignee.liens || []) : null;
    const g = coucheLiens.selectAll("g.lien").data(carte.liens, (l) => l.id).join((entree) => {
      const e = entree.append("g").attr("class", "lien");
      e.append("path").attr("class", "zone");
      e.append("path").attr("class", "trait2");
      e.append("path").attr("class", "trait");
      e.append("g").attr("class", "delai");
      e.append("g").attr("class", "polarite");
      e.append("text").attr("class", "detail-lien");
      e.append("title");
      return e;
    });
    g.each(function (l) {
      const geo = geometrieLien(l, noeuds);
      const s = d3.select(this);
      if (!geo) { s.style("display", "none"); return; }
      s.style("display", null);
      const { p0, c, p1 } = geo;
      const d = `M${p0[0]},${p0[1]} Q${c[0]},${c[1]} ${p1[0]},${p1[1]}`;
      const estSel = sel && sel.genre === "lien" && sel.id === l.id;
      const enBoucle = dansBoucle && dansBoucle.has(l.id);
      const incertain = l.statut !== "demontre";
      s.attr("data-type", l.type).attr("data-statut", l.statut).classed("selection", estSel).classed("en-boucle", !!enBoucle);
      s.select("path.zone").attr("d", d);
      const larg = EPAISSEUR_LIEN[l.intensite] || 1.9;
      const marqueur = l.type === "influence" ? "ouverte" : estSel ? "fleche-sel" : enBoucle ? "fleche-boucle" : incertain ? "fleche-incertain" : "fleche";
      s.select("path.trait").attr("d", d)
        .style("stroke-width", l.type === "flux" ? larg + 1 : l.type === "influence" ? Math.max(1, larg - 0.6) : larg)
        .style("stroke-dasharray", l.type === "dependance" ? "1.5 4" : incertain ? "7 5" : null)
        .attr("marker-end", `url(#${uid}-${marqueur})`);
      // Flux : double trait (tuyau), notation des diagrammes de stocks et flux
      s.select("path.trait2").attr("d", d).style("display", l.type === "flux" ? null : "none").style("stroke-width", larg + 5);
      // Délai : deux traits parallèles au milieu (notation des diagrammes causaux)
      const m = bezier(p0, c, p1, 0.5), t = tangente(p0, c, p1, 0.5), nrm = [-t[1], t[0]];
      const aDelai = l.delai && l.delai.valeur != null && l.delai.valeur !== "";
      s.select("g.delai").style("display", aDelai ? null : "none").attr("transform", `translate(${m[0]},${m[1]})`)
        .html(aDelai ? [-3, 3].map((o) => `<line x1="${t[0] * o - nrm[0] * 8}" y1="${t[1] * o - nrm[1] * 8}" x2="${t[0] * o + nrm[0] * 8}" y2="${t[1] * o + nrm[1] * 8}"/>`).join("") : "");
      // Polarité près de la flèche
      const pp = bezier(p0, c, p1, 0.82), tp = tangente(p0, c, p1, 0.82), np = [-tp[1], tp[0]];
      const signe = l.polarite === 1 ? "+" : l.polarite === -1 ? "−" : "?";
      reperesLiens.push([pp[0] + np[0] * 13, pp[1] + np[1] * 13]);
      if (aDelai) reperesLiens.push(m);
      s.select("g.polarite").style("display", l.type === "dependance" && l.polarite == null ? "none" : null).attr("transform", `translate(${pp[0] + np[0] * 13},${pp[1] + np[1] * 13})`)
        .attr("data-signe", l.polarite === 1 ? "plus" : l.polarite === -1 ? "moins" : "inconnu")
        .html(`<circle r="8.5"/><text y="0.5">${signe}</text>`);
      const txt = [libelleDelai(l.delai) && "délai " + libelleDelai(l.delai), estSel && l.confiance && "confiance " + l.confiance].filter(Boolean).join(" · ");
      s.select("text.detail-lien").attr("x", m[0] + nrm[0] * 16).attr("y", m[1] + nrm[1] * 16 + 4).attr("text-anchor", "middle").text(txt);
      const a = noeuds.get(l.source), b = noeuds.get(l.cible);
      s.select("title").text(`${a.libelle} → ${b.libelle}\n${TYPES_LIENS[l.type] || l.type}, polarité ${signe}, ${l.statut === "demontre" ? "relation démontrée" : "relation incertaine"}${l.hypothese ? "\nHypothèse : " + l.hypothese : ""}\nUn lien dessiné n'est pas une preuve de causalité.`);
    });
    g.on("click", (e, l) => { e.stopPropagation(); choisir({ genre: "lien", id: l.id }); });
  }

  function rendreBoucles() {
    const noeuds = parId();
    const b = boucleSurlignee;
    coucheBoucles.selectAll("path").data(b ? (b.liens || []).map((id) => carte.liens.find((l) => l.id === id)).filter(Boolean) : [], (l) => l.id)
      .join("path").attr("class", "surlignage-boucle")
      .attr("d", (l) => { const g = geometrieLien(l, noeuds); return g ? `M${g.p0[0]},${g.p0[1]} Q${g.c[0]},${g.c[1]} ${g.p1[0]},${g.p1[1]}` : ""; });
  }

  function rendreEtiquettesBoucles() {
    const noeuds = parId();
    const boucles = (analyseCourante?.boucles || []).filter((b) => (b.noeuds || []).every((id) => noeuds.has(id)));
    const g = coucheEtiquettesBoucles.selectAll("g.etiquette-boucle").data(boucles, (b) => b.id).join((e) => {
      const x = e.append("g").attr("class", "etiquette-boucle");
      x.append("path").attr("class", "arc"); x.append("text").attr("class", "lettre"); x.append("text").attr("class", "delai-boucle");
      return x;
    });
    // Placement : au barycentre de la boucle si la place est libre, sinon au plus près,
    // en spirale, sans recouvrir un nœud ni une autre étiquette de boucle.
    const R_ETIQ = 24, places = [];
    const libre = (x, y) => carte.noeuds.every((n) => Math.abs(x - n.x) > n._w / 2 + R_ETIQ || Math.abs(y - n.y) > n._h / 2 + R_ETIQ)
      && places.every((q) => Math.hypot(x - q[0], y - q[1]) > 2 * R_ETIQ + 6)
      && reperesLiens.every((q) => Math.hypot(x - q[0], y - q[1]) > R_ETIQ + 10);
    const position = new Map();
    boucles.forEach((b) => {
      const pts = b.noeuds.map((id) => noeuds.get(id));
      const mx = d3.mean(pts, (p) => p.x), my = d3.mean(pts, (p) => p.y);
      let best = [mx, my];
      if (!libre(mx, my)) {
        trouve: for (let rayon = 28; rayon <= 260; rayon += 18) {
          for (let k = 0; k < 16; k++) {
            const a = (k / 16) * 2 * Math.PI, x = mx + rayon * Math.cos(a), y = my + rayon * Math.sin(a);
            if (libre(x, y)) { best = [x, y]; break trouve; }
          }
        }
      }
      places.push(best); position.set(b.id, best);
    });
    g.each(function (b) {
      const pts = b.noeuds.map((id) => noeuds.get(id));
      const [cx, cy] = position.get(b.id);
      let aire = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; aire += p.x * q.y - q.x * p.y; });
      const horaire = aire > 0; // repère SVG : y vers le bas
      const r = 17, s = d3.select(this);
      s.attr("transform", `translate(${cx},${cy})`).classed("active", boucleSurlignee && boucleSurlignee.id === b.id).attr("data-type", b.type);
      // arc de 300° avec pointe, dans le sens de circulation de la boucle
      const a0 = -Math.PI / 2 + 0.5, a1 = a0 + Math.PI * 1.7;
      const P = (a) => [Math.cos(a) * r, Math.sin(a) * r];
      const [x0, y0] = P(horaire ? a0 : -a0 + Math.PI), [x1, y1] = P(horaire ? a1 : -a1 + Math.PI);
      s.select("path.arc").attr("d", `M${x0},${y0} A${r},${r} 0 1 ${horaire ? 1 : 0} ${x1},${y1}`)
        .attr("marker-end", `url(#${uid}-fleche-boucle)`);
      s.select("text.lettre").attr("y", 6).text(b.libelle || b.type);
      s.select("text.delai-boucle").attr("y", r + 16).text(b.delai_total ? b.delai_total : "");
    });
    g.on("click", (e, b) => { e.stopPropagation(); surlignerBoucle(boucleSurlignee && boucleSurlignee.id === b.id ? null : b); options.surBoucle && options.surBoucle(boucleSurlignee); });
  }

  function rendreGroupes() {
    const groupes = d3.groups(carte.noeuds.filter((n) => n.groupe), (n) => n.groupe);
    const g = couchGroupes.selectAll("g.groupe").data(groupes, (d) => d[0]).join((e) => { const x = e.append("g").attr("class", "groupe"); x.append("path"); x.append("text"); return x; });
    g.each(function ([nom, ns]) {
      const pts = ns.flatMap((n) => { const p = 26; return [[n.x - n._w / 2 - p, n.y - n._h / 2 - p - 10], [n.x + n._w / 2 + p, n.y - n._h / 2 - p - 10], [n.x + n._w / 2 + p, n.y + n._h / 2 + p], [n.x - n._w / 2 - p, n.y + n._h / 2 + p]]; });
      const hull = d3.polygonHull(pts) || pts;
      const s = d3.select(this);
      s.select("path").attr("d", d3.line().curve(d3.curveCatmullRomClosed.alpha(0.9))(hull));
      const haut = hull.reduce((a, p) => (p[1] < a[1] ? p : a), hull[0]);
      s.select("text").attr("x", haut[0]).attr("text-anchor", "middle").attr("y", haut[1] + (niveau === 1 ? -10 / k : 20)).style("font-size", niveau === 1 ? `${15 / k}px` : null).text(nom);
    });
  }

  function appliquerFocus() {
    if (!focus) { svg.classed("focalise", false); coucheNoeuds.selectAll("g.noeud").classed("voisin", false); coucheLiens.selectAll("g.lien").classed("voisin", false); return; }
    const voisins = new Set([focus]);
    carte.liens.forEach((l) => { if (l.source === focus) voisins.add(l.cible); if (l.cible === focus) voisins.add(l.source); });
    svg.classed("focalise", true);
    coucheNoeuds.selectAll("g.noeud").classed("voisin", (n) => voisins.has(n.id)).classed("centre", (n) => n.id === focus);
    coucheLiens.selectAll("g.lien").classed("voisin", (l) => l.source === focus || l.cible === focus);
  }

  function cadrer(noeuds, duree = 450, maxK = 1.6, minK = 0.15) {
    if (!noeuds.length) { svg.transition().duration(duree).call(zoom.transform, d3.zoomIdentity.translate(el.clientWidth / 2, el.clientHeight / 2)); return; }
    const x0 = d3.min(noeuds, (n) => n.x - n._w / 2), x1 = d3.max(noeuds, (n) => n.x + n._w / 2);
    const y0 = d3.min(noeuds, (n) => n.y - n._h / 2 - 20), y1 = d3.max(noeuds, (n) => n.y + n._h / 2 + 20);
    const W = el.clientWidth || 800, H = el.clientHeight || 600, m = lectureSeule ? 20 : 44;
    const kk = Math.max(minK, Math.min(maxK, (W - 2 * m) / Math.max(1, x1 - x0), (H - 2 * m) / Math.max(1, y1 - y0)));
    const t = d3.zoomIdentity.translate(W / 2, H / 2).scale(kk).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    svg.transition().duration(duree).ease(d3.easeCubicOut).call(zoom.transform, t);
  }

  function focaliser(id) {
    focus = id && carte.noeuds.some((n) => n.id === id) ? id : null;
    appliquerFocus();
    if (focus) {
      const v = new Set([focus]);
      carte.liens.forEach((l) => { if (l.source === focus) v.add(l.cible); if (l.cible === focus) v.add(l.source); });
      cadrer(carte.noeuds.filter((n) => v.has(n.id)), 500, 2.2);
    } else cadrer(carte.noeuds);
    options.surFocus && options.surFocus(focus);
  }

  function surlignerBoucle(b) {
    boucleSurlignee = b;
    svg.classed("boucle-active", !!b);
    const ids = new Set(b ? b.noeuds : []);
    coucheNoeuds.selectAll("g.noeud").classed("en-boucle", (n) => ids.has(n.id));
    rendreLiens(); rendreBoucles(); rendreEtiquettesBoucles();
  }

  // Clavier : Suppr efface la sélection, Échap la relâche
  const clavier = (e) => {
    if (!el.isConnected) return;
    const cible = e.target;
    if (cible && (cible.tagName === "INPUT" || cible.tagName === "TEXTAREA" || cible.tagName === "SELECT" || cible.isContentEditable)) return;
    if ((e.key === "Delete" || e.key === "Backspace") && sel && !lectureSeule) { e.preventDefault(); api.supprimerSelection(); }
    else if (e.key === "Escape") { if (focus) focaliser(null); else if (boucleSurlignee) surlignerBoucle(null); else choisir(null); }
  };
  window.addEventListener("keydown", clavier);

  const surlignerLiens = (ids) => {
    if (!ids || !ids.length) { surlignerBoucle(null); return; }
    const set = new Set(ids.map(String));
    const noeuds = [...new Set(carte.liens.filter((l) => set.has(l.id)).flatMap((l) => [l.source, l.cible]))];
    surlignerBoucle({ id: "_surligne", liens: [...set], noeuds });
  };
  rendre();
  if (options.surligner) surlignerLiens(options.surligner);
  // Premier affichage : en édition, jamais en vue globale (étiquettes lisibles), quitte à déborder un peu.
  // Recadré tant que l'utilisateur n'a pas déplacé la vue et que le conteneur change de taille.
  // En lecture seule, le cadre prend la hauteur qu'exige la carte pour être cadrée par sa largeur
  // (entre 440 px et 80 % de la fenêtre), sauf si l'hôte impose sa propre hauteur.
  const hauteurImposee = !!el.style.height;
  const ajusterHauteur = () => {
    if (!lectureSeule || hauteurImposee || !carte.noeuds.length) return;
    const x0 = d3.min(carte.noeuds, (n) => n.x - n._w / 2), x1 = d3.max(carte.noeuds, (n) => n.x + n._w / 2);
    const y0 = d3.min(carte.noeuds, (n) => n.y - n._h / 2 - 20), y1 = d3.max(carte.noeuds, (n) => n.y + n._h / 2 + 20);
    const W = el.clientWidth || 800, kk = Math.min(1.25, (W - 40) / Math.max(1, x1 - x0));
    const h = Math.round(Math.max(440, Math.min((y1 - y0) * kk + 40, window.innerHeight * 0.8)));
    if (Math.abs(el.clientHeight - h) > 4) el.style.minHeight = h + "px";
  };
  const cadrageInitial = () => { ajusterHauteur(); cadrer(carte.noeuds, 0, 1.25, lectureSeule ? 0.3 : 0.62); };
  requestAnimationFrame(() => requestAnimationFrame(cadrageInitial));
  let tailleVue = [el.clientWidth, el.clientHeight];
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
    const t = [el.clientWidth, el.clientHeight];
    if (Math.abs(t[0] - tailleVue[0]) + Math.abs(t[1] - tailleVue[1]) > 8) { tailleVue = t; if (!interagi) cadrageInitial(); }
  }) : null;
  ro && ro.observe(el);

  const api = {
    maj(c) { carte = normaliser(c); if (sel && !(sel.genre === "noeud" ? carte.noeuds : carte.liens).some((x) => x.id === sel.id)) sel = null; rendre(); },
    analyse(r) { analyseCourante = r; if (boucleSurlignee && !(r?.boucles || []).some((b) => b.id === boucleSurlignee.id)) boucleSurlignee = null; rendre(); },
    surlignerBoucle(b) { surlignerBoucle(b); },
    surligner(ids) { surlignerLiens(ids); },
    selectionner(s) { sel = s; rendre(); },
    mode(m, type) { mode = m; if (type) typeNouveau = type; svg.attr("data-mode", mode); },
    ajuster() { focus = null; appliquerFocus(); cadrer(carte.noeuds); },
    zoomer(f) { svg.transition().duration(200).call(zoom.scaleBy, f); },
    focaliser,
    supprimerSelection() {
      if (!sel) return;
      if (sel.genre === "noeud") { carte.noeuds = carte.noeuds.filter((n) => n.id !== sel.id); carte.liens = carte.liens.filter((l) => l.source !== sel.id && l.cible !== sel.id); if (focus === sel.id) focus = null; }
      else carte.liens = carte.liens.filter((l) => l.id !== sel.id);
      emettre("suppression"); choisir(null);
    },
    obtenir() { return propre(); },
    detruire() { ro && ro.disconnect(); window.removeEventListener("keydown", clavier); svg.on(".zoom", null); el.innerHTML = ""; el.classList.remove("carte-canevas"); },
  };
  return api;
}
