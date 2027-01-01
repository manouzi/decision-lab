// Vues D3 propres au parcours (propriété : modélisation).
// Couleur d'une stratégie = son identité (ordre de saisie fixe), jamais son rang.
import { couleurSerie, formatNombre as fmt } from "@ui/graphiques.js";

export const ORDRE = ["concentration", "uniforme", "dynamique", "alternance", "marges"];
export const COURT = { concentration: "Concentr.", uniforme: "Uniforme", dynamique: "Dynamique", alternance: "Alternance", marges: "Marges" };
const court = (t) => t.replace(/\s*\(.*\)\s*$/, "");
export const couleurStrategie = (id) => couleurSerie(Math.max(0, ORDRE.indexOf(id)));

const SIGNE = { 1: "+", "-1": "−", 0: "?" };

/** Rendu simple et lisible d'une carte (contrat §4), utilisé si le System Mapper n'est pas disponible. */
export function carteSimple(el, carte, { boucle = null } = {}) {
  const d3 = window.d3;
  el.innerHTML = "";
  const N = carte.noeuds, L = carte.liens;
  const xs = N.map((n) => n.x), ys = N.map((n) => n.y);
  const pad = 80, w = 130, h = 44;
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
  const W = Math.max(...xs) - x0 + pad, H = Math.max(...ys) - y0 + pad;
  const svg = d3.select(el).append("svg").attr("viewBox", `${x0} ${y0} ${W} ${H}`)
    .attr("class", "pt-carte").attr("role", "img").attr("aria-label", carte.titre || "carte du système");
  svg.append("defs").append("marker").attr("id", "pt-fleche").attr("viewBox", "0 0 10 10").attr("refX", 9).attr("refY", 5)
    .attr("markerWidth", 7).attr("markerHeight", 7).attr("orient", "auto-start-reverse")
    .append("path").attr("d", "M0,0 L10,5 L0,10 z").attr("fill", "var(--encre-3)");
  const pos = Object.fromEntries(N.map((n) => [n.id, n]));
  const dansBoucle = new Set();
  if (boucle) boucle.noeuds.forEach((id, i) => dansBoucle.add(id + ">" + boucle.noeuds[(i + 1) % boucle.noeuds.length]));
  // point de sortie sur le bord du rectangle
  const bord = (a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.min(Math.abs((w / 2) / (dx || 1e-9)), Math.abs((h / 2) / (dy || 1e-9)));
    return [a.x + dx * t, a.y + dy * t];
  };
  const gl = svg.append("g");
  for (const l of L) {
    const a = pos[l.source], b = pos[l.cible];
    if (!a || !b) continue;
    const [x1, y1] = bord(a, b), [x2, y2] = bord(b, a);
    const actif = dansBoucle.has(l.source + ">" + l.cible);
    const horsModele = l.proprietes && l.proprietes.dans_modele === false;
    gl.append("line").attr("x1", x1).attr("y1", y1).attr("x2", x2).attr("y2", y2)
      .attr("stroke", actif ? "var(--accent)" : horsModele ? "var(--trait)" : "var(--encre-3)")
      .attr("stroke-width", actif ? 2.6 : l.statut === "demontre" ? 1.8 : 1.1)
      .attr("stroke-dasharray", l.statut === "incertain" || l.statut === "intuition" ? "5 4" : null)
      .attr("marker-end", "url(#pt-fleche)")
      .append("title").text(`${a.libelle} → ${b.libelle} (${l.polarite > 0 ? "même sens" : l.polarite < 0 ? "sens opposé" : "polarité inconnue"})\n${l.hypothese || ""}${horsModele ? "\nAbsent de la simulation." : ""}`);
    gl.append("text").attr("x", (x1 + x2) / 2).attr("y", (y1 + y2) / 2 - 4).attr("text-anchor", "middle")
      .attr("class", "pt-signe").text(SIGNE[String(l.polarite ?? 0)]);
  }
  const gn = svg.append("g").selectAll("g").data(N).join("g").attr("transform", (n) => `translate(${n.x - w / 2},${n.y - h / 2})`);
  gn.append("rect").attr("width", w).attr("height", h).attr("rx", 6)
    .attr("fill", "var(--surface)").attr("stroke", (n) => `var(--st-${n.statut || "incertain"})`).attr("stroke-width", 1.6);
  gn.append("text").attr("x", w / 2).attr("y", 14).attr("text-anchor", "middle").attr("class", "pt-type").text((n) => n.type);
  gn.append("text").attr("x", w / 2).attr("y", 31).attr("text-anchor", "middle").attr("class", "pt-libelle")
    .text((n) => (n.libelle.length > 22 ? n.libelle.slice(0, 21) + "…" : n.libelle));
  gn.append("title").text((n) => `${n.libelle} — ${n.description || ""} (statut : ${n.statut})`);
  return { detruire: () => { el.innerHTML = ""; } };
}

/** Carte des régions : pour chaque case (x, y), la stratégie en tête ; hachurée si indistincte. */
export function grilleRegions(el, res, libelles) {
  const d3 = window.d3;
  el.innerHTML = "";
  const g = res.grille, nx = res.valeurs_x.length, ny = res.valeurs_y.length;
  const c = 64, m = { g: 90, h: 10, b: 56 };
  const W = m.g + nx * c + 10, H = m.h + ny * c + m.b;
  const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("class", "pt-grille")
    .attr("role", "img").attr("aria-label", "Stratégie en tête selon deux paramètres");
  const motif = svg.append("defs").append("pattern").attr("id", "pt-hachure").attr("width", 6).attr("height", 6)
    .attr("patternUnits", "userSpaceOnUse").attr("patternTransform", "rotate(45)");
  motif.append("line").attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", 6).attr("stroke", "var(--surface)").attr("stroke-width", 2.5);
  g.forEach((ligne, j) => ligne.forEach((k, i) => {
    const x = m.g + i * c, y = m.h + (ny - 1 - j) * c;
    const gc = svg.append("g");
    gc.append("rect").attr("x", x + 1).attr("y", y + 1).attr("width", c - 2).attr("height", c - 2).attr("rx", 4)
      .attr("fill", couleurStrategie(k.gagnante)).attr("opacity", k.distinct ? 0.9 : 0.45);
    if (!k.distinct) gc.append("rect").attr("x", x + 1).attr("y", y + 1).attr("width", c - 2).attr("height", c - 2).attr("fill", "url(#pt-hachure)");
    gc.append("text").attr("x", x + c / 2).attr("y", y + c / 2 + 4).attr("text-anchor", "middle").attr("class", "pt-case")
      .text(COURT[k.gagnante] || k.gagnante);
    const det = Object.entries(k.moyennes).map(([s, v]) => `${libelles[s] || s} : ${fmt(v)}  (meilleure dans ${Math.round(100 * k.p_meilleure[s])} % des futurs)`).join("\n");
    gc.append("title").text(`${res.libelle_x} = ${fmt(k.x)}, ${res.libelle_y} = ${fmt(k.y)}\n${k.distinct ? "En tête" : "En tête, mais écart non distinguable du hasard"} : ${libelles[k.gagnante]}\n${det}`);
  }));
  res.valeurs_x.forEach((v, i) => svg.append("text").attr("x", m.g + i * c + c / 2).attr("y", m.h + ny * c + 16).attr("text-anchor", "middle").attr("class", "pt-axe").text(fmt(v)));
  res.valeurs_y.forEach((v, j) => svg.append("text").attr("x", m.g - 8).attr("y", m.h + (ny - 1 - j) * c + c / 2 + 4).attr("text-anchor", "end").attr("class", "pt-axe").text(fmt(v)));
  svg.append("text").attr("x", m.g + (nx * c) / 2).attr("y", H - 10).attr("text-anchor", "middle").attr("class", "pt-titre-axe").text(court(res.libelle_x));
  svg.append("text").attr("transform", `translate(14,${m.h + (ny * c) / 2}) rotate(-90)`).attr("text-anchor", "middle").attr("class", "pt-titre-axe").text(court(res.libelle_y));
  return { detruire: () => { el.innerHTML = ""; } };
}

/** Carte de chaleur : heures par activité et par semaine (futur moyen déterministe). */
export function chaleurHeures(el, heures, activites) {
  const d3 = window.d3;
  el.innerHTML = "";
  const T = heures.length, A = activites.length;
  const cw = 11, ch = 18, mg = 170;
  const W = mg + T * cw + 10, H = A * ch + 30;
  const max = d3.max(heures.flat()) || 1;
  const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("class", "pt-chaleur")
    .attr("role", "img").attr("aria-label", "Heures consacrées à chaque activité, semaine par semaine");
  activites.forEach((a, j) => {
    svg.append("text").attr("x", mg - 8).attr("y", j * ch + 13).attr("text-anchor", "end").attr("class", "pt-axe")
      .text((a.genre === "projet" ? "▪ " : "◦ ") + a.libelle);
    for (let t = 0; t < T; t++) {
      const v = heures[t][j];
      svg.append("rect").attr("x", mg + t * cw).attr("y", j * ch).attr("width", cw - 1).attr("height", ch - 2)
        .attr("fill", "var(--sequentiel)").attr("opacity", v > 0 ? 0.12 + 0.88 * (v / max) : 0.04)
        .append("title").text(`Semaine ${t + 1} — ${a.libelle} : ${fmt(v)} h`);
    }
  });
  for (let t = 0; t < T; t += 4) svg.append("text").attr("x", mg + t * cw).attr("y", A * ch + 14).attr("class", "pt-axe").text(t + 1);
  svg.append("text").attr("x", mg + T * cw).attr("y", A * ch + 26).attr("text-anchor", "end").attr("class", "pt-titre-axe").text("semaines");
  return { detruire: () => { el.innerHTML = ""; } };
}

