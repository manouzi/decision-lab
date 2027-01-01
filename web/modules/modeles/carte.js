// Carte interactive des relations entre modèles mentaux (D3, disposition par forces).
export function monterCarteModeles(el, carte, { centre, surSelection } = {}) {
  const L = 960, H = 640;
  const familles = Object.keys(carte.familles);
  const couleur = (f) => `var(--mm-fam-${familles.indexOf(f) % 6})`;
  const noeuds = carte.noeuds.map((n) => ({ ...n }));
  const index = new Map(noeuds.map((n) => [n.id, n]));
  const liens = carte.liens.filter((l) => index.has(l.source) && index.has(l.cible)).map((l) => ({ ...l, source: l.source, target: l.cible }));
  const degre = new Map(noeuds.map((n) => [n.id, 0]));
  liens.forEach((l) => { degre.set(l.source, degre.get(l.source) + 1); degre.set(l.target, degre.get(l.target) + 1); });
  const rayon = (n) => 7 + 2.2 * Math.sqrt(degre.get(n.id)) + (n.vedette ? 3 : 0);
  // Ancrage doux par famille : les familles occupent des secteurs, sans prétendre à une vérité.
  const ancre = (f) => { const a = (2 * Math.PI * familles.indexOf(f)) / familles.length; return [L / 2 + 230 * Math.cos(a), H / 2 + 180 * Math.sin(a)]; };

  const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${L} ${H}`).attr("class", "mm-carte-svg").attr("role", "img").attr("aria-label", "Carte des relations entre modèles mentaux");
  const zone = svg.append("g");
  svg.call(d3.zoom().scaleExtent([0.5, 3]).on("zoom", (e) => zone.attr("transform", e.transform)));
  const gL = zone.append("g"), gN = zone.append("g");
  const bulle = d3.select(el).append("div").attr("class", "mm-carte-bulle").style("opacity", 0);

  const traits = gL.selectAll("line").data(liens).join("line").attr("class", "mm-carte-lien")
    .on("mouseenter", (e, l) => montrer(e, `${l.source.titre} — ${l.target.titre}${l.relation ? " : " + l.relation : ""}`))
    .on("mouseleave", cacher);
  const gs = gN.selectAll("g").data(noeuds).join("g").attr("class", "mm-carte-noeud").attr("tabindex", 0)
    .on("click", (e, n) => surSelection?.(n.id))
    .on("keydown", (e, n) => { if (e.key === "Enter") surSelection?.(n.id); })
    .on("mouseenter", (e, n) => { surligner(n); montrer(e, n.accroche); })
    .on("mouseleave", () => { surligner(null); cacher(); })
    .call(d3.drag().on("start", (e, n) => { if (!e.active) sim.alphaTarget(0.2).restart(); n.fx = n.x; n.fy = n.y; })
      .on("drag", (e, n) => { n.fx = e.x; n.fy = e.y; })
      .on("end", (e, n) => { if (!e.active) sim.alphaTarget(0); n.fx = null; n.fy = null; }));
  gs.append("circle").attr("r", rayon).attr("fill", (n) => couleur(n.famille));
  gs.append("text").attr("dy", (n) => rayon(n) + 13).attr("text-anchor", "middle").text((n) => n.titre);

  const leg = svg.append("g").attr("class", "mm-carte-legende").attr("transform", "translate(14,18)");
  familles.forEach((f, i) => {
    const g = leg.append("g").attr("transform", `translate(0,${i * 18})`);
    g.append("circle").attr("r", 6).attr("fill", couleur(f));
    g.append("text").attr("x", 12).attr("y", 4).text(carte.familles[f]);
  });

  const sim = d3.forceSimulation(noeuds)
    .force("lien", d3.forceLink(liens).id((n) => n.id).distance(80).strength(0.5))
    .force("charge", d3.forceManyBody().strength(-260))
    .force("x", d3.forceX((n) => ancre(n.famille)[0]).strength(0.06))
    .force("y", d3.forceY((n) => ancre(n.famille)[1]).strength(0.06))
    .force("collision", d3.forceCollide().radius((n) => rayon(n) + 22))
    .on("tick", () => {
      traits.attr("x1", (l) => l.source.x).attr("y1", (l) => l.source.y).attr("x2", (l) => l.target.x).attr("y2", (l) => l.target.y);
      gs.attr("transform", (n) => `translate(${n.x},${n.y})`);
    });

  function surligner(n) {
    const voisins = new Set(n ? [n.id] : []);
    if (n) liens.forEach((l) => { if (l.source.id === n.id) voisins.add(l.target.id); if (l.target.id === n.id) voisins.add(l.source.id); });
    gs.classed("estompe", (x) => n && !voisins.has(x.id));
    traits.classed("actif", (l) => n && (l.source.id === n.id || l.target.id === n.id)).classed("estompe", (l) => n && l.source.id !== n.id && l.target.id !== n.id);
  }
  function montrer(e, texte) {
    const r = el.getBoundingClientRect();
    bulle.text(texte).style("left", `${e.clientX - r.left + 12}px`).style("top", `${e.clientY - r.top + 12}px`).style("opacity", 1);
  }
  function cacher() { bulle.style("opacity", 0); }
  if (centre && index.has(centre)) setTimeout(() => surligner(index.get(centre)), 900);
  return () => { sim.stop(); svg.remove(); bulle.remove(); };
}
