// Cadre commun des expériences 4, 8, 9 (mandat §11) : problème → prédiction →
// paramètres → simulation réelle → résultats → comparaison → mécanismes → limites → application.
// Chaque expérience exporte monterExperience(el, ctx) → démontage.
import { render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { api } from "@ui/api.js";
import { Page, EnTete, Panneau, Note, Curseur as CurseurDS } from "@ui/composants.js";
import { html, nf, Hypotheses } from "../commun.js";
import { chargerStyleStudio } from "../matrice.js";

/** Adaptateur vers le Curseur du design system (signature courte des définitions d'expériences). */
export function Curseur({ lib, v, min, max, pas, fixer, format = (x) => nf(x, 3) }) {
  return html`<${CurseurDS} libelle=${lib} valeur=${v} min=${min} max=${max} pas=${pas} format=${format} surChangement=${fixer} />`;
}

/** Graphe de courbes simple (D3). series : [{nom, points: [[x, y]], pointille}] */
export function Courbes({ series, x = "", y = "", hauteur = 220, reperes = [] }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; if (!el || !window.d3) return;
    const d3 = window.d3; el.innerHTML = "";
    const L = 640, H = hauteur, m = { g: 48, d: 150, h: 12, b: 34 };
    const pts = series.flatMap((s) => s.points);
    if (!pts.length) return;
    const sx = d3.scaleLinear().domain(d3.extent(pts, (p) => p[0])).range([m.g, L - m.d]);
    const sy = d3.scaleLinear().domain(d3.extent([...pts.map((p) => p[1]), ...reperes.filter((r) => r.y != null).map((r) => r.y)])).nice().range([H - m.b, m.h]);
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${L} ${H}`).attr("role", "img").attr("aria-label", `${y} selon ${x}`);
    svg.append("g").attr("class", "axe").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(sx).ticks(6));
    svg.append("g").attr("class", "axe").attr("transform", `translate(${m.g},0)`).call(d3.axisLeft(sy).ticks(5));
    reperes.forEach((r) => {
      if (r.x != null) svg.append("line").attr("x1", sx(r.x)).attr("x2", sx(r.x)).attr("y1", m.h).attr("y2", H - m.b).attr("stroke", "var(--encre-3)").attr("stroke-dasharray", "3 3");
      if (r.y != null) svg.append("line").attr("x1", m.g).attr("x2", L - m.d).attr("y1", sy(r.y)).attr("y2", sy(r.y)).attr("stroke", "var(--encre-3)").attr("stroke-dasharray", "3 3");
      svg.append("text").attr("x", r.x != null ? sx(r.x) + 4 : L - m.d - 4).attr("y", r.y != null ? sy(r.y) - 4 : m.h + 10).attr("text-anchor", r.x != null ? "start" : "end").text(r.texte);
    });
    series.forEach((s, k) => {
      svg.append("path").datum(s.points).attr("fill", "none").attr("stroke", `var(--serie-${(k % 8) + 1})`).attr("stroke-width", 1.8)
        .attr("stroke-dasharray", s.pointille ? "5 4" : null).attr("d", d3.line().x((p) => sx(p[0])).y((p) => sy(p[1])));
    });
    // Étiquettes en bout de courbe, écartées pour ne pas se chevaucher (12 px au moins).
    const etq = series.map((s) => { const fin = s.points[s.points.length - 1]; return { nom: s.nom, x: sx(fin[0]) + 6, y: sy(fin[1]) + 4 }; })
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < etq.length; i++) if (etq[i].y - etq[i - 1].y < 12) etq[i].y = etq[i - 1].y + 12;
    etq.forEach((e) => svg.append("text").attr("x", e.x).attr("y", e.y).text(e.nom));
    svg.append("text").attr("x", (m.g + L - m.d) / 2).attr("y", H - 3).attr("text-anchor", "middle").text(x);
    svg.append("text").attr("x", 4).attr("y", 10).text(y);
  }, [JSON.stringify(series), JSON.stringify(reperes)]);
  return html`<div class="studio-graphe" ref=${ref}></div>`;
}

/** Cadre : gère la prédiction, le lancement, l'instantané de comparaison. */
function Experience({ def }) {
  const [par, setPar] = useState(def.parametres);
  const [pred, setPred] = useState(null);
  const [r, setR] = useState(null);
  const [err, setErr] = useState(null);
  const [garde, setGarde] = useState(null);
  const [calcul, setCalcul] = useState(false);
  const lancer = async () => {
    setCalcul(true);
    try { setR(await def.lancer(api, par)); setErr(null); } catch (e) { setErr(String(e.message || e)); }
    setCalcul(false);
  };
  const fixer = (cle) => (v) => setPar({ ...par, [cle]: v });
  return html`<${Page} largeur="large" classe="studio">
    <${EnTete} surtitre=${`Expérience ${def.numero} · Decision Studio`} titre=${def.titre} />
    <div class="studio-prose">${def.probleme}</div>
    <div class="studio-prediction"><p><strong>Votre prédiction, avant de simuler :</strong> ${def.prediction.question}</p>
      <div class="studio-barre">${def.prediction.choix.map((c) => html`<button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" aria-pressed=${pred === c} onClick=${() => setPred(c)}>${c}</button>`)}</div>
      ${pred && r && def.prediction.verdict ? html`<p>${def.prediction.verdict(pred, r, par)}</p>` : null}</div>
    <div class="studio-grille">
      <div class="studio-panneau"><h2 style="margin-top:0">Paramètres</h2>${def.controles(par, fixer)}
        <div class="studio-barre"><button class="dl-bouton" disabled=${calcul || !pred} onClick=${lancer}>${pred ? (calcul ? "Simulation…" : "Lancer la simulation") : "Faites d'abord une prédiction"}</button>
          ${r ? html`<button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" onClick=${() => setGarde({ r, par: { ...par } })}>Garder ce résultat pour comparer</button>` : null}</div>
        ${err ? html`<${Note} type="attention">${err}</${Note}>` : null}</div>
      <div class="studio-panneau"><h2 style="margin-top:0">Résultats</h2>${r ? def.resultats(r, par) : html`<p class="studio-petit">Lancez une simulation.</p>`}</div>
    </div>
    ${garde && r ? html`<div class="studio-panneau"><h2 style="margin-top:0">Comparer deux situations</h2>${def.comparer(garde, { r, par })}</div>` : null}
    <div class="studio-grille">
      <div class="studio-prose"><h2>Mécanismes</h2>${def.mecanismes}</div>
      <div class="studio-prose"><h2>Application concrète</h2>${def.application}</div>
    </div>
    ${r ? html`<${Hypotheses} r=${r} ouvert=${true} titre="Hypothèses et limites de cette simulation" />` : null}
  </${Page}>`;
}

export function monterDefinition(el, def) {
  chargerStyleStudio();
  render(html`<${Experience} def=${def} />`, el);
  return () => render(null, el);
}
