// Décisions sous incertitude, valeur de l'information, arbres, coût-bénéfice,
// comparaisons par paires. Les données vivent dans le document de décision
// (clés `incertitude`, `arbre`, `cout_benefice`, `ahp`).
import { useEffect, useRef, useState } from "preact/hooks";
import { api } from "@ui/api.js";
import { Curseur } from "@ui/composants.js";
import { formatNombre } from "@ui/graphiques.js";
import { html, nf, pc, copie, Hypotheses, Avertissements } from "./commun.js";

function useCalcul(url, corps, actif = true) {
  const [r, setR] = useState(null);
  const [err, setErr] = useState(null);
  const cle = JSON.stringify(corps);
  useEffect(() => {
    if (!actif || !corps) return;
    let annule = false;
    const t = setTimeout(() => api.post(url, corps).then((x) => { if (!annule) { setR(x); setErr(null); } })
      .catch((e) => { if (!annule) setErr(String(e.message || e)); }), 200);
    return () => { annule = true; clearTimeout(t); };
  }, [url, cle, actif]);
  return [r, err];
}

const libOpt = (decision, id) => (decision.options.find((o) => o.id === id) || {}).libelle || id;
const marque = (ok) => (ok ? html`<span title="retenue par ce critère">◆</span>` : "");

/* ------------------------------------------------------------------ incertitude */
const INC_VIDE = (decision) => ({
  options: decision.options.map((o) => o.id), scenarios: ["Scénario favorable", "Scénario défavorable"],
  gains: decision.options.map(() => [0, 0]), probabilites: [0.5, 0.5],
});

export function Incertitude({ decision, changer }) {
  const T = decision.incertitude || INC_VIDE(decision);
  const [alpha, setAlpha] = useState(0.5);
  const avecP = Array.isArray(T.probabilites);
  const [r, err] = useCalcul("/api/decision/incertitude", { ...T, alpha });
  const corpsInfo = avecP && T.signal ? { ...T, vraisemblances: T.signal.vraisemblances, cout_information: T.signal.cout } : avecP ? T : null;
  const [ri] = useCalcul("/api/decision/information", corpsInfo, !!corpsInfo);
  const [ra] = useCalcul("/api/decision/attente", avecP ? { ...T, ...(T.attente || {}) } : null, avecP);
  const maj = (f) => { const d = copie(decision); d.incertitude = copie(T); f(d.incertitude); changer(d); };
  const R = r && r.resultat;
  const sommeP = avecP ? T.probabilites.reduce((a, b) => a + Number(b), 0) : 1;
  const colonnes = R ? [
    ["maximin", "Pire cas (maximin)"], ["maximax", "Meilleur cas (maximax)"], ["hurwicz", `Hurwicz α=${nf(alpha)}`],
    ["laplace", "Moyenne simple"], ...(R.valeur_esperee ? [["valeur_esperee", "Valeur espérée"]] : []), ["regret", "Regret maximal"]] : [];
  return html`<div class="studio-panneau">
    <h2 style="margin-top:0">Décider sans savoir quel futur se réalisera</h2>
    ${T.description ? html`<p class="studio-sous-titre">${T.description}</p>` : null}
    <div style="overflow-x:auto"><table class="studio-table">
      <thead><tr><th>Option</th>${T.scenarios.map((s, k) => html`<th>
        <input value=${s} onChange=${(e) => maj((t) => { t.scenarios[k] = e.target.value; })} /></th>`)}
        <th><button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" onClick=${() => maj((t) => { t.scenarios.push("Nouveau scénario"); t.gains.forEach((g) => g.push(0)); if (t.probabilites) t.probabilites.push(0); })}>+ scénario</button></th></tr></thead>
      <tbody>
        ${T.options.map((oid, i) => html`<tr><th scope="row">${libOpt(decision, oid)}</th>
          ${T.scenarios.map((_, k) => html`<td><input type="number" step="any" value=${T.gains[i][k]}
            onChange=${(e) => maj((t) => { t.gains[i][k] = Number(e.target.value); })} /></td>`)}<td></td></tr>`)}
        ${avecP ? html`<tr><th scope="row">Probabilité ${T.statut_probabilites ? html`<span class="studio-pastille">${T.statut_probabilites}</span>` : null}</th>
          ${T.probabilites.map((p, k) => html`<td><input type="number" min="0" max="1" step="0.05" value=${p}
            onChange=${(e) => maj((t) => { t.probabilites[k] = Number(e.target.value); })} /></td>`)}
          <td class=${Math.abs(sommeP - 1) > 1e-6 ? "studio-erreur" : "studio-petit"}>somme ${nf(sommeP, 3)}</td></tr>` : null}
      </tbody></table></div>
    <div class="studio-barre">
      <label class="studio-petit"><input type="checkbox" checked=${avecP} onChange=${(e) => maj((t) => { t.probabilites = e.target.checked ? t.scenarios.map(() => 1 / t.scenarios.length) : null; })} />
        J'ose attribuer des probabilités aux scénarios</label>
      <div style="min-width:280px"><${Curseur} libelle="Optimisme (α de Hurwicz)" valeur=${alpha} min=${0} max=${1} pas=${0.05} format=${(v) => nf(v)} surChangement=${setAlpha} /></div>
    </div>
    ${err ? html`<p class="studio-erreur">${err}</p>` : null}
    ${R ? html`<table class="studio-table"><thead><tr><th>Option</th>${colonnes.map(([, l]) => html`<th class="n">${l}</th>`)}</tr></thead>
      <tbody>${T.options.map((oid, i) => html`<tr><th scope="row">${libOpt(decision, oid)}</th>
        ${colonnes.map(([k]) => { const v = k === "regret" ? R.regret.max[i] : R[k].valeurs[i]; return html`<td class="n">${nf(v, 2)} ${marque(R[k].retenues.includes(i))}</td>`; })}</tr>`)}</tbody></table>
      <p class="studio-petit">◆ = option retenue par ce critère. Chaque colonne traduit une attitude face à l'incertitude ; aucune n'est « la bonne ».</p>
      <p class="studio-petit">Selon votre optimisme α : ${R.hurwicz.bascules.map((s) => `de ${nf(s.de)} à ${nf(s.a)} → ${s.retenues.map((i) => libOpt(decision, T.options[i])).join(", ")}`).join(" ; ")}.</p>
      <details class="studio-hyp"><summary>Table des regrets</summary><table class="studio-table"><tbody>
        ${T.options.map((oid, i) => html`<tr><th scope="row">${libOpt(decision, oid)}</th>${R.regret.table[i].map((v) => html`<td class="n">${nf(v)}</td>`)}</tr>`)}</tbody></table></details>
      <${Hypotheses} r=${r} /><${Avertissements} liste=${r.avertissements} />` : null}
    ${ri ? html`<${Information} decision=${decision} T=${T} r=${ri} maj=${maj} />` : null}
    ${ra ? html`<${Attente} T=${T} r=${ra} maj=${maj} />` : null}
  </div>`;
}

function Information({ decision, T, r, maj }) {
  const P = r.resultat.parfaite, I = r.resultat.imparfaite;
  return html`<h3>Combien vaut une information ?</h3>
    <p>Savoir à l'avance quel scénario se réalisera vaudrait au plus <strong>${nf(P.evpi, 2)}</strong> ${T.unite || ""} (valeur espérée avec information parfaite ${nf(P.valeur_esperee_information_parfaite)} contre ${nf(P.valeur_esperee_sans_information)} sans).
      C'est un plafond : aucune étude, aucun test ne vaut plus.</p>
    ${T.signal ? html`<p><strong>${T.signal.libelle}</strong> (information imparfaite) :</p>
      <table class="studio-table"><thead><tr><th>Si le scénario est…</th>${T.signal.signaux.map((s) => html`<th class="n">P(« ${s} »)</th>`)}</tr></thead>
        <tbody>${T.scenarios.map((s, k) => html`<tr><th scope="row">${s}</th>${T.signal.vraisemblances[k].map((v, j) => html`<td><input type="number" min="0" max="1" step="0.05" value=${v}
          onChange=${(e) => maj((t) => { t.signal.vraisemblances[k][j] = Number(e.target.value); })} /></td>`)}</tr>`)}</tbody></table>
      ${I ? html`<p>Valeur de cette information : <strong>${nf(I.evsi, 2)}</strong> (${I.efficacite === null ? "—" : pc(I.efficacite)} de l'information parfaite) ;
        coût ${nf(T.signal.cout)} → gain net ${nf(I.gain_net, 2)}. ${I.gain_net > 0 ? "Elle vaut plus qu'elle ne coûte, selon ces hypothèses." : "Elle coûte plus qu'elle ne rapporte, selon ces hypothèses."}</p>
        <p class="studio-petit">Choix selon le signal : ${T.signal.signaux.map((s, k) => `« ${s} » → ${(I.choix_selon_signal[k] || []).map((i) => libOpt(decision, T.options[i])).join(", ") || "—"}`).join(" ; ")}.</p>` : null}` : null}
    <${Hypotheses} r=${r} />`;
}

function Attente({ T, r, maj }) {
  const R = r.resultat;
  const a = T.attente || { cout_attente: 0, revelation: 1 };
  return html`<h3>Décider maintenant ou attendre ?</h3>
    <div class="studio-barre">
      <label class="studio-petit">Coût d'attendre <input type="number" step="0.5" style="width:70px" value=${a.cout_attente} onChange=${(e) => maj((t) => { t.attente = { ...a, cout_attente: Number(e.target.value) }; })} /></label>
      <label class="studio-petit">Probabilité d'en savoir plus en attendant <input type="number" min="0" max="1" step="0.1" style="width:70px" value=${a.revelation} onChange=${(e) => maj((t) => { t.attente = { ...a, revelation: Number(e.target.value) }; })} /></label>
    </div>
    <p>Décider maintenant : ${nf(R.decider_maintenant)} ; attendre : ${nf(R.attendre)}. Attendre vaut la peine tant que son coût reste sous <strong>${nf(R.cout_attente_seuil)}</strong>. Pour une décision réversible, ce seuil compte moins : on peut corriger en route.</p>
    <${Hypotheses} r=${r} />`;
}

/* ------------------------------------------------------------------ arbre */
function parcourir(n, chemin, f) {
  f(n, chemin);
  (n.enfants || []).forEach((e, k) => parcourir(e.noeud, [...chemin, k], f));
}
function atteindre(racine, chemin) {
  let n = racine; for (const k of chemin) n = n.enfants[k].noeud; return n;
}

function DessinArbre({ calc }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; if (!el || !window.d3 || !calc) return;
    const d3 = window.d3; el.innerHTML = "";
    const h = d3.hierarchy({ noeud: calc, branche: "" }, (d) => (d.noeud.enfants || []).map((e) => ({ ...e })));
    const feuilles = h.leaves().length;
    const L = 1000, H = Math.max(240, feuilles * 56), m = 24;
    d3.tree().size([H - 2 * m, L - 90])(h);
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${L} ${H}`).attr("role", "img").attr("aria-label", "Arbre de décision");
    const g = svg.append("g").attr("transform", `translate(${m},${m})`);
    g.selectAll("path").data(h.links()).join("path")
      .attr("d", (l) => `M${l.source.y},${l.source.x}C${(l.source.y + l.target.y) / 2},${l.source.x} ${(l.source.y + l.target.y) / 2},${l.target.x} ${l.target.y},${l.target.x}`)
      .attr("fill", "none").attr("stroke", "var(--encre-3)").attr("stroke-width", 1.2)
      .attr("stroke-dasharray", (l) => (l.source.data.noeud.type === "decision" && !l.target.data.retenue ? "4 3" : null));
    const halo = (sel) => sel.attr("paint-order", "stroke").attr("stroke", "var(--surface)").attr("stroke-width", 4).attr("stroke-linejoin", "round");
    g.selectAll("text.b").data(h.links()).join("text").attr("class", "b")
      .attr("x", (l) => l.target.y - 12).attr("y", (l) => l.target.x - 8).attr("text-anchor", "end")
      .text((l) => `${l.target.data.branche}${l.target.data.probabilite != null ? ` (p=${nf(l.target.data.probabilite, 3)})` : ""}${l.target.data.cout ? ` −${nf(l.target.data.cout)}` : ""}${l.source.data.noeud.type === "decision" && l.target.data.retenue ? " ✓" : ""}`)
      .call(halo);
    const n = g.selectAll("g.n").data(h.descendants()).join("g").attr("class", "n").attr("transform", (d) => `translate(${d.y},${d.x})`);
    n.append("path").attr("d", (d) => (d.data.noeud.type === "decision" ? "M-7,-7H7V7H-7Z" : d.data.noeud.type === "hasard" ? d3.symbol(d3.symbolCircle, 150)() : "M-7,0L7,-7V7Z"))
      .attr("fill", "var(--surface)").attr("stroke", "var(--encre)");
    n.append("text").attr("x", (d) => (d.data.noeud.type === "terminal" ? 11 : 0)).attr("y", (d) => (d.data.noeud.type === "terminal" ? 4 : 20))
      .attr("text-anchor", (d) => (d.data.noeud.type === "terminal" ? "start" : "middle")).style("font-weight", "600")
      .text((d) => `${d.data.noeud.type === "terminal" ? "" : "≈ "}${nf(d.data.noeud.valeur, 2)}`).call(halo);
  }, [calc]);
  return html`<div class="studio-graphe" ref=${ref}></div>`;
}

export function Arbre({ decision, changer }) {
  const A = decision.arbre;
  const [brut, setBrut] = useState(null);
  const [r, err] = useCalcul("/api/decision/arbre", A, !!A);
  if (!A) return html`<div class="studio-panneau"><p>Aucun arbre dans cette décision.</p>
    <button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" onClick=${() => { const d = copie(decision); d.arbre = { racine: { id: "racine", type: "decision", libelle: "Choix", enfants: decision.options.slice(0, 2).map((o) => ({ branche: o.libelle, noeud: { type: "terminal", valeur: 0 } })) } }; changer(d); }}>Créer un arbre simple</button></div>`;
  const champs = [];
  parcourir(A.racine, [], (n, ch) => {
    (n.enfants || []).forEach((e, k) => {
      if (n.type === "hasard") champs.push({ ch, k, cle: "probabilite", lib: `${e.branche} : probabilité`, v: e.probabilite });
      if (e.cout) champs.push({ ch, k, cle: "cout", lib: `${e.branche} : coût`, v: e.cout });
    });
    if (n.type === "terminal") champs.push({ ch, cle: "valeur", lib: `Valeur finale (${ch.length ? "chemin " + ch.map((x) => x + 1).join(".") : "racine"})`, v: n.valeur });
  });
  const maj = (c, v) => {
    const d = copie(decision);
    const n = atteindre(d.arbre.racine, c.ch);
    if (c.cle === "valeur") n.valeur = v; else n.enfants[c.k][c.cle] = v;
    changer(d);
  };
  return html`<div class="studio-panneau">
    <h2 style="margin-top:0">Arbre de décision</h2>
    ${A.description ? html`<p class="studio-sous-titre">${A.description}</p>` : null}
    <p class="studio-petit">□ décision · ○ hasard · ◁ résultat. « ≈ » : valeur espérée calculée à rebours. ✓ : branche de plus grande valeur espérée ; les autres en pointillés.</p>
    ${err ? html`<p class="studio-erreur">${err}</p>` : null}
    ${r ? html`<${DessinArbre} calc=${r.resultat.arbre} />
      <p>Politique de plus grande valeur espérée : ${r.resultat.politique.map((p) => `${p.libelle || p.noeud} → ${p.choix.join(" ou ")}`).join(" ; ")}.</p>
      ${(() => { const v = r.resultat.arbre.enfants ? r.resultat.arbre.enfants.map((e) => e.valeur).sort((a, b) => b - a) : []; return v.length > 1 ? html`<p class="studio-petit">Écart entre les deux meilleures branches au départ : ${nf(v[0] - v[1], 2)}.
        ${v[0] - v[1] < 0.05 * Math.max(Math.abs(v[0]), 1) ? " C'est faible au regard de l'imprécision des nombres saisis : la conclusion peut s'inverser avec une hypothèse à peine différente (essayez de modifier le coût d'attente)." : ""}</p>` : null; })()}` : null}
    ${A.notes ? html`<ul class="studio-petit">${A.notes.map((x) => html`<li>${x}</li>`)}</ul>` : null}
    <details class="studio-hyp"><summary>Modifier les nombres de l'arbre</summary>
      <table class="studio-table"><tbody>${champs.map((c) => html`<tr><td>${c.lib}</td><td><input type="number" step="any" value=${c.v}
        onChange=${(e) => maj(c, Number(e.target.value))} /></td></tr>`)}</tbody></table></details>
    <details class="studio-hyp"><summary>Structure complète (JSON, pour experts)</summary>
      <textarea class="studio-code" value=${brut ?? JSON.stringify(A, null, 2)} onInput=${(e) => setBrut(e.target.value)}></textarea>
      <button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" onClick=${() => { try { const d = copie(decision); d.arbre = JSON.parse(brut ?? JSON.stringify(A)); setBrut(null); changer(d); } catch (e) { alert("JSON invalide : " + e.message); } }}>Appliquer</button>
    </details>
    ${r ? html`<${Hypotheses} r=${r} />` : null}
  </div>`;
}

/* ------------------------------------------------------------------ coût-bénéfice */
function GrapheVAN({ options }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; if (!el || !window.d3) return;
    const d3 = window.d3; el.innerHTML = "";
    const L = 420, H = 200, m = { g: 50, d: 10, h: 10, b: 30 };
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${L} ${H}`).attr("role", "img").attr("aria-label", "Valeur actuelle nette selon le taux");
    const tous = options.flatMap((o) => o.sensibilite);
    const x = d3.scaleLinear().domain(d3.extent(tous, (d) => d.taux)).range([m.g, L - m.d]);
    const y = d3.scaleLinear().domain(d3.extent([0, ...tous.map((d) => d.van)])).nice().range([H - m.b, m.h]);
    svg.append("g").attr("class", "axe").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat(d3.format(".0%")));
    svg.append("g").attr("class", "axe").attr("transform", `translate(${m.g},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((v) => formatNombre(v)));
    svg.append("text").attr("x", m.g + 4).attr("y", m.h + 9).attr("class", "studio-axe-titre").text("valeur actuelle nette");
    svg.append("line").attr("x1", m.g).attr("x2", L - m.d).attr("y1", y(0)).attr("y2", y(0)).attr("stroke", "var(--encre-3)");
    options.forEach((o, k) => {
      svg.append("path").datum(o.sensibilite).attr("fill", "none").attr("stroke", `var(--serie-${k + 1})`).attr("stroke-width", 1.8)
        .attr("d", d3.line().x((d) => x(d.taux)).y((d) => y(d.van)));
      const fin = o.sensibilite[o.sensibilite.length - 1];
      svg.append("text").attr("x", x(fin.taux) - 4).attr("y", y(fin.van) - 5).attr("text-anchor", "end").text(o.libelle);
    });
    svg.append("text").attr("x", L / 2).attr("y", H - 2).attr("text-anchor", "middle").text("taux d'actualisation");
  }, [options]);
  return html`<div class="studio-graphe" ref=${ref}></div>`;
}

export function CoutBenefice({ decision, changer }) {
  const CB = decision.cout_benefice;
  const corps = CB ? { ...CB, taux_sensibilite: Array.from({ length: 16 }, (_, k) => k / 100) } : null;
  const [r, err] = useCalcul("/api/decision/cout-benefice", corps, !!CB);
  if (!CB) return html`<div class="studio-panneau"><p>Aucune analyse coût-bénéfice dans cette décision.</p>
    <button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" onClick=${() => { const d = copie(decision); d.cout_benefice = { taux: 0.04, periode: "an", options: [{ id: "a", libelle: "Option A", couts: [100, 0, 0], benefices: [0, 60, 60] }] }; changer(d); }}>Créer</button></div>`;
  const n = Math.max(...CB.options.map((o) => Math.max(o.couts.length, o.benefices.length)));
  const maj = (f) => { const d = copie(decision); f(d.cout_benefice); changer(d); };
  return html`<div class="studio-panneau">
    <h2 style="margin-top:0">Analyse coût-bénéfice (données fictives)</h2>
    ${CB.description ? html`<p class="studio-sous-titre">${CB.description}</p>` : null}
    <div style="max-width:420px"><${Curseur} libelle=${`Taux d'actualisation (par ${CB.periode || "an"})`} valeur=${CB.taux} min=${0} max=${0.15} pas=${0.005}
      format=${(v) => pc(v, 1)} surChangement=${(v) => maj((c) => { c.taux = v; })} /></div>
    <div style="overflow-x:auto"><table class="studio-table"><thead><tr><th>Option</th><th></th>${Array.from({ length: n }, (_, t) => html`<th class="n">${CB.periode || "an"} ${t}</th>`)}</tr></thead>
      <tbody>${CB.options.map((o, i) => ["couts", "benefices"].map((cle) => html`<tr>
        ${cle === "couts" ? html`<th scope="row" rowspan="2">${o.libelle}</th>` : null}<td class="studio-petit">${cle === "couts" ? "coûts" : "bénéfices"}</td>
        ${Array.from({ length: n }, (_, t) => html`<td><input type="number" step="any" value=${o[cle][t] ?? 0}
          onChange=${(e) => maj((c) => { const a = c.options[i][cle]; while (a.length <= t) a.push(0); a[t] = Number(e.target.value); })} /></td>`)}</tr>`))}</tbody></table></div>
    ${err ? html`<p class="studio-erreur">${err}</p>` : null}
    ${r ? html`<div class="studio-grille"><table class="studio-table"><thead><tr><th>Option</th><th class="n">Valeur actuelle nette</th><th class="n">Bénéfices / coûts</th><th class="n">Taux interne</th><th class="n">Récupération</th></tr></thead>
      <tbody>${r.resultat.options.map((o) => html`<tr><th scope="row">${o.libelle}</th><td class="n">${nf(o.van, 0)}</td><td class="n">${nf(o.ratio_benefice_cout, 2)}</td>
        <td class="n">${o.tri === null ? "—" : pc(o.tri, 1)}</td><td class="n">${o.delai_recuperation === null ? "non récupéré" : `${o.delai_recuperation} ${CB.periode || "an"}(s)`}</td></tr>`)}</tbody></table>
      <${GrapheVAN} options=${r.resultat.options} /></div>
      <${Avertissements} liste=${r.avertissements} /><${Hypotheses} r=${r} />` : null}
  </div>`;
}

/* ------------------------------------------------------------------ comparaisons par paires (AHP) */
const ECHELLE = [9, 7, 5, 3, 1, 1 / 3, 1 / 5, 1 / 7, 1 / 9];
const MOTS = { 1: "égale", 3: "un peu plus", 5: "nettement plus", 7: "beaucoup plus", 9: "extrêmement plus" };

export function Paires({ decision, changer }) {
  const crit = decision.criteres.filter((c) => c.nature === "quantitatif" || (c.nature === "ordinal" && c.conversion_numerique));
  const jug = (decision.ahp && decision.ahp.jugements) || [];
  const val = (a, b) => { const j = jug.find((x) => x.a === a && x.b === b); if (j) return j.valeur; const k = jug.find((x) => x.a === b && x.b === a); return k ? 1 / k.valeur : 1; };
  const paires = [];
  crit.forEach((a, i) => crit.slice(i + 1).forEach((b) => paires.push([a, b])));
  const corps = crit.length >= 2 ? { elements: crit.map((c) => c.id), jugements: paires.map(([a, b]) => ({ a: a.id, b: b.id, valeur: val(a.id, b.id) })) } : null;
  const [r, err] = useCalcul("/api/decision/ahp", corps, !!corps);
  const fixer = (a, b, v) => {
    const d = copie(decision);
    d.ahp = d.ahp || {}; d.ahp.jugements = (d.ahp.jugements || []).filter((x) => !((x.a === a && x.b === b) || (x.a === b && x.b === a)));
    d.ahp.jugements.push({ a, b, valeur: v }); changer(d);
  };
  const appliquer = () => {
    const d = copie(decision);
    r.resultat.elements.forEach((id, k) => { d.criteres.find((c) => c.id === id).poids = Math.round(1000 * r.resultat.poids[k]) / 1000; });
    changer(d);
  };
  if (!corps) return html`<div class="studio-panneau"><p>Il faut au moins deux critères numériques.</p></div>`;
  const R = r && r.resultat;
  return html`<div class="studio-panneau">
    <h2 style="margin-top:0">Trouver ses poids par comparaisons deux à deux</h2>
    <p class="studio-sous-titre">Plutôt que de donner des pourcentages, comparez les critères par paires (échelle de Saaty). La méthode en déduit des poids
      et mesure si vos jugements se contredisent. Les poids de la matrice ne changent que si vous cliquez sur « Appliquer ».</p>
    <table class="studio-table"><tbody>${paires.map(([a, b]) => { const v = val(a.id, b.id); return html`<tr>
      <td style="width:30%">${a.libelle}</td>
      <td><select class="dl-saisie" value=${String(v)} onChange=${(e) => fixer(a.id, b.id, Number(e.target.value))}>
        ${ECHELLE.map((x) => html`<option value=${String(x)}>${x >= 1 ? (x === 1 ? "importance égale" : `« ${a.libelle} » ${MOTS[x]} important (${x})`) : `« ${b.libelle} » ${MOTS[Math.round(1 / x)]} important (${Math.round(1 / x)})`}</option>`)}
      </select></td><td style="width:30%">${b.libelle}</td></tr>`; })}</tbody></table>
    ${err ? html`<p class="studio-erreur">${err}</p>` : null}
    ${R ? html`<table class="studio-table" style="margin-top:12px"><thead><tr><th>Critère</th><th class="n">Poids actuel</th><th class="n">Poids déduit des paires</th></tr></thead>
      <tbody>${R.elements.map((id, k) => { const c = crit.find((x) => x.id === id); const tot = crit.reduce((s, x) => s + (Number(x.poids) || 0), 0) || 1;
        return html`<tr><td>${c.libelle}</td><td class="n">${pc((Number(c.poids) || 0) / tot, 1)}</td><td class="n">${pc(R.poids[k], 1)}</td></tr>`; })}</tbody></table>
      <p>Ratio de cohérence : <strong>${R.ratio_coherence === null ? "—" : nf(R.ratio_coherence, 3)}</strong>
        ${R.ratio_coherence > 0.1 ? html` — jugements sensiblement contradictoires. Jugement le plus en tension : « ${crit[R.plus_incoherent.i].libelle} » / « ${crit[R.plus_incoherent.j].libelle} » (saisi ${nf(R.plus_incoherent.saisi)}, vos autres jugements impliquent ≈ ${nf(R.plus_incoherent.implicite)}).` : " — jugements globalement cohérents (seuil conventionnel 0,10)."}</p>
      <button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" onClick=${appliquer}>Appliquer ces poids à la matrice</button>
      <${Avertissements} liste=${r.avertissements} /><${Hypotheses} r=${r} />` : null}
  </div>`;
}
