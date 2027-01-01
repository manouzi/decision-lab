// Vues d'analyse multicritère : comparaison des méthodes, sensibilité des poids,
// tirages de poids, « qu'est-ce qui devrait être différent ? ».
import { useEffect, useRef, useState } from "preact/hooks";
import { Curseur, Note } from "@ui/composants.js";
import { formatNombre } from "@ui/graphiques.js";
import { html, nf, pc, Hypotheses, Avertissements, serie } from "./commun.js";

const lib = (decision, id) => (decision.options.find((o) => o.id === id) || { libelle: id }).libelle || id;
const libC = (decision, id) => (decision.criteres.find((c) => c.id === id) || { libelle: id }).libelle || id;
const liste = (decision, ids) => (ids && ids.length ? ids.map((i) => lib(decision, i)).join(", ") : "aucune");

/* ------------------------------------------------------------------ comparaison des méthodes */
export function Comparaison({ decision, analyse, parametres, changerParametres }) {
  const [prediction, setPrediction] = useState(null);
  if (!analyse) return html`<p class="studio-petit">Calcul en cours…</p>`;
  const R = analyse.resultat;
  if (prediction === null) {
    return html`<div class="studio-prediction">
      <p><strong>Avant de regarder les calculs :</strong> d'après vous, quelle option ces critères et ces poids
      placeront-ils le plus souvent en tête ? (Prédire d'abord aide à repérer ce qui vous surprend.)</p>
      <div class="studio-barre">
        ${decision.options.map((o) => html`<button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" onClick=${() => setPrediction(o.id)}>${o.libelle}</button>`)}
        <button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" onClick=${() => setPrediction("")}>Je ne sais pas</button>
      </div></div>`;
  }
  const sp = R.somme_ponderee, smaa = R.acceptabilite, par = R.pareto, sur = R.surclassement, lex = R.lexicographique, sat = R.satisfaction;
  const spO = Object.fromEntries((sp.options || []).map((o) => [o.id, o]));
  const smO = Object.fromEntries((smaa.options || []).map((o) => [o.id, o]));
  const paO = Object.fromEntries((par.options || []).map((o) => [o.id, o]));
  const saO = Object.fromEntries(((sat && sat.options) || []).map((o) => [o.id, o]));
  const etapeLex = (id) => { const k = (lex.etapes || []).findIndex((e) => e.ecartees.includes(id)); return k < 0 ? null : lex.etapes[k]; };
  const maxScore = Math.max(...(sp.options || []).map((o) => o.score || 0), 1e-9);
  const tetes = {
    "Somme pondérée": (sp.options || []).filter((o) => o.rang === 1).map((o) => o.id),
    "Tirages de poids (le plus souvent 1re)": smaa.disponible ? [smaa.options.reduce((a, b) => (b.probabilite_premier > a.probabilite_premier ? b : a)).id] : [],
    "Surclassement (non surclassées)": sur.disponible ? sur.non_surclassees : [],
    "Règles lexicographiques": lex.retenues,
  };
  const ensembles = Object.values(tetes).map((x) => [...x].sort().join("|"));
  const accord = ensembles.every((e) => e === ensembles[0]);
  return html`
    ${prediction !== "" ? html`<p class="studio-petit">Votre prédiction : ${lib(decision, prediction)}.
      ${tetes["Somme pondérée"].includes(prediction) ? "" : " Elle diffère de la somme pondérée : qu'est-ce que vos poids disent que votre intuition ne disait pas, ou l'inverse ?"}</p>` : null}
    <div class="studio-panneau">
      <h2 style="margin-top:0">Ce que disent plusieurs méthodes</h2>
      <p class="studio-sous-titre">Chaque méthode repose sur une autre idée de ce qu'est un « bon choix ». Options dans l'ordre de saisie.
      ${accord ? " Ici, les méthodes convergent : c'est un signe de robustesse, pas une preuve." : " Ici, elles ne désignent pas les mêmes options : ce désaccord est une information sur votre problème."}</p>
      <div style="overflow-x:auto"><table class="studio-table">
        <thead><tr><th>Option</th><th>Contraintes</th><th class="n">Somme pondérée</th><th class="n">Rang</th>
          <th class="n">Tirages : 1re</th><th>Pareto</th><th>Surclassement</th><th>Lexicographique</th>${sat && sat.disponible ? html`<th>Seuils</th>` : null}</tr></thead>
        <tbody>${decision.options.map((o) => {
          const s = spO[o.id] || {}, m = smO[o.id] || {}, p = paO[o.id] || {}, el = R.eliminations[o.id];
          const et = etapeLex(o.id);
          return html`<tr>
            <th scope="row">${o.libelle}</th>
            <td>${el ? html`<span class="studio-m-pastille-contrainte">éliminée</span> <span class="studio-petit">${el.map((x) => `${x.libelle} ${x.operateur} ${x.seuil} (valeur ${nf(x.valeur, 3)})`).join(" ; ")}</span>` : "respectées"}</td>
            <td class="n">${s.score === null || s.score === undefined ? "—" : html`<span class="studio-barre-val" style=${`width:${Math.round(60 * s.score / maxScore)}px;margin-right:6px`}></span>${nf(s.score, 3)}`}</td>
            <td class="n">${s.rang ?? (s.eliminee ? "hors" : "—")}</td>
            <td class="n">${m.probabilite_premier !== undefined ? pc(m.probabilite_premier, 1) : "—"}</td>
            <td>${p.incomplete ? "incomplète" : p.efficace ? "non dominée" : `dominée par ${liste(decision, p.dominee_par)}`}</td>
            <td>${!sur.disponible ? "—" : !sur.options.includes(o.id) ? "hors (éliminée)" : sur.non_surclassees.includes(o.id) ? "non surclassée" : "surclassée"}</td>
            <td>${lex.retenues.includes(o.id) ? "retenue" : et ? `écartée sur « ${et.libelle} »` : "hors (éliminée)"}</td>
            ${sat && sat.disponible ? html`<td>${saO[o.id].satisfaisante ? "tous atteints" : saO[o.id].manques.map((x) => x.libelle).join(", ")}</td>` : null}
          </tr>`;
        })}</tbody>
      </table></div>
      <div class="studio-grille" style="margin-top:12px">
        <div>
          <h3>Idées derrière chaque méthode</h3>
          <ul class="studio-petit">
            <li><strong>Somme pondérée</strong> : tout se compense ; un point perdu ici se rachète ailleurs.</li>
            <li><strong>Tirages de poids</strong> : et si vos poids étaient un peu différents ? Fréquence à laquelle chaque option finit première.</li>
            <li><strong>Pareto</strong> : sans aucun poids, quelles options ne sont battues partout par aucune autre ?</li>
            <li><strong>Surclassement</strong> : une majorité de critères doit soutenir l'option, et aucun critère ne doit s'y opposer fortement (veto).</li>
            <li><strong>Lexicographique</strong> : le critère prioritaire d'abord ; les suivants ne servent qu'à départager.</li>
          </ul>
        </div>
        <div>
          <h3>Réglages des méthodes non compensatoires</h3>
          <${Curseur} libelle="Seuil de concordance (majorité requise)" valeur=${parametres.seuil_concordance} min=${0.5} max=${1} pas=${0.05}
            format=${(v) => nf(v)} surChangement=${(v) => changerParametres({ seuil_concordance: v })} />
          <${Curseur} libelle="Seuil de discordance (veto)" valeur=${parametres.seuil_discordance} min=${0.05} max=${1} pas=${0.05}
            format=${(v) => nf(v)} surChangement=${(v) => changerParametres({ seuil_discordance: v })} />
          <${Curseur} libelle="Tolérance lexicographique (part de l'échelle)" valeur=${parametres.tolerance} min=${0} max=${0.3} pas=${0.01}
            format=${(v) => pc(v)} surChangement=${(v) => changerParametres({ tolerance: v })} />
          <p class="studio-petit">Ordre lexicographique utilisé : ${lex.ordre_criteres.map((c) => libC(decision, c)).join(" → ")}.</p>
        </div>
      </div>
      <${Hypotheses} r=${analyse} titre="Hypothèses communes" />
      <${Hypotheses} r=${sp} titre="Somme pondérée : hypothèses" />
      <${Hypotheses} r=${par} titre="Pareto : hypothèses" />
      ${sur.disponible ? html`<${Hypotheses} r=${sur} titre="Surclassement : hypothèses" />` : null}
      <${Hypotheses} r=${lex} titre="Lexicographique : hypothèses" />
    </div>
    <${Avertissements} liste=${analyse.avertissements} />
    <${Redondance} decision=${decision} r=${R.redondance} />
    <${ADiscuter} decision=${decision} liste=${R.a_discuter} />`;
}

/** Bandeau affiché dès l'ouverture quand deux critères classent les options de la même façon. */
export function AlerteRedondance({ analyse }) {
  const r = analyse && analyse.resultat && analyse.resultat.redondance;
  if (!r || !r.paires || !r.paires.length) return null;
  return html`<${Note} type="attention" titre="Double comptage possible.">
    ${r.paires.map((p) => html`« ${p.libelles[0]} » et « ${p.libelles[1]} » classent les options presque de la même façon
      (corrélation des rangs ${nf(p.correlation, 2)}). S'ils mesurent au fond la même chose, leurs deux poids comptent deux fois
      la même préférence : envisagez d'en retirer un ou de partager le poids entre eux. `)}
  </${Note}>`;
}

function Redondance({ decision, r }) {
  return html`<div class="studio-panneau">
    <h3 style="margin-top:0">Critères peut-être redondants</h3>
    ${r.paires.length ? html`<ul>${r.paires.map((p) => html`<li>« ${p.libelles[0]} » et « ${p.libelles[1]} » classent les options
      presque de la même façon (corrélation des rangs ${nf(p.correlation, 2)}). Mesurent-ils la même chose ? Si oui, leur poids compte deux fois.</li>`)}</ul>`
      : html`<p class="studio-petit">Aucune paire de critères ne classe les options de façon presque identique (seuil ${nf(r.seuil)}).</p>`}
    <${Avertissements} liste=${r.avertissements} />
    <${Hypotheses} r=${r} />
  </div>`;
}

function ADiscuter({ decision, liste: l }) {
  if (!l || !l.length) return null;
  return html`<div class="studio-panneau">
    <h3 style="margin-top:0">À discuter : ce que les scores ne contiennent pas</h3>
    <p class="studio-petit">Ces critères restent qualitatifs ou ordinaux ; ils ne sont pas dans la somme pondérée. Ils peuvent, à eux seuls, justifier un autre choix.</p>
    ${l.map((c) => html`<h3>${c.libelle}</h3><table class="studio-table"><tbody>
      ${decision.options.map((o) => html`<tr><th scope="row" style="width:220px">${o.libelle}</th><td>${c.valeurs[o.id] ?? "—"}</td></tr>`)}
    </tbody></table>`)}
  </div>`;
}

/* ------------------------------------------------------------------ sensibilité */
function GrapheSensibilite({ decision, c }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; if (!el || !window.d3) return;
    const d3 = window.d3;
    el.innerHTML = "";
    const L = 340, H = 190, m = { g: 36, d: 18, h: 10, b: 30 };
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${L} ${H}`).attr("role", "img")
      .attr("aria-label", `Score de chaque option selon le poids de ${c.libelle}`);
    const ids = Object.keys(c.courbes);
    const vals = ids.flatMap((i) => c.courbes[i]);
    const x = d3.scaleLinear().domain([0, 1]).range([m.g, L - m.d]);
    const y = d3.scaleLinear().domain([Math.min(0, d3.min(vals)), Math.max(1e-6, d3.max(vals))]).nice().range([H - m.b, m.h]);
    (c.segments || []).forEach((s, k) => {
      svg.append("rect").attr("x", x(s.de)).attr("width", Math.max(0, x(s.a) - x(s.de))).attr("y", m.h).attr("height", H - m.b - m.h)
        .attr("fill", k % 2 ? "var(--surface-2)" : "transparent");
    });
    svg.append("g").attr("class", "axe").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat(d3.format(".0%")));
    svg.append("g").attr("class", "axe").attr("transform", `translate(${m.g},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => formatNombre(v)));
    decision.options.forEach((o, k) => {
      const v = c.courbes[o.id]; if (!v) return;
      svg.append("line").attr("x1", x(0)).attr("x2", x(1)).attr("y1", y(v[0])).attr("y2", y(v[1]))
        .attr("stroke", serie(k)).attr("stroke-width", 1.8);
    });
    svg.append("line").attr("x1", x(c.poids_actuel)).attr("x2", x(c.poids_actuel)).attr("y1", m.h).attr("y2", H - m.b)
      .attr("stroke", "var(--encre)").attr("stroke-dasharray", "3 3");
    svg.append("text").attr("x", x(c.poids_actuel) + 3).attr("y", m.h + 10).text("poids actuel");
    svg.append("text").attr("x", L / 2).attr("y", H - 2).attr("text-anchor", "middle").text(`poids de « ${c.libelle} »`);
  }, [c, decision]);
  return html`<div class="studio-graphe" ref=${ref}></div>`;
}

export function Sensibilite({ decision, analyse, parametres, changerParametres }) {
  if (!analyse) return html`<p class="studio-petit">Calcul en cours…</p>`;
  const S = analyse.resultat.sensibilite, A = analyse.resultat.acceptabilite;
  return html`
    <div class="studio-panneau">
      <h2 style="margin-top:0">Quand le classement change-t-il ?</h2>
      <p class="studio-sous-titre">Pour chaque critère, on fait varier son seul poids de 0 à 100 % (les autres gardent leurs proportions).
      Chaque droite est une option ; les bandes alternées montrent les zones où l'option en tête ne change pas.</p>
      <${Legende} decision=${decision} />
      ${!S.disponible ? html`<p>${S.raison}</p>` : html`<div class="studio-grille">${S.criteres.map((c) => html`<div>
        <h3>${c.libelle}</h3><div class="meta">axe vertical : score pondéré (0 à 1)</div>
        <${GrapheSensibilite} decision=${decision} c=${c} />
        <p class="studio-petit">${c.intervalle_stable
          ? `Avec le poids actuel (${pc(c.poids_actuel)}), la tête reste ${liste(decision, (c.segments.find((s) => s.de <= c.poids_actuel + 1e-9 && c.poids_actuel <= s.a + 1e-9) || {}).tete)} tant que ce poids reste entre ${pc(c.intervalle_stable[0])} et ${pc(c.intervalle_stable[1])}.` : ""}
          ${c.bascules.length ? " Bascules : " + c.bascules.map((b) => `à ${pc(b.poids, 1)}, ${liste(decision, b.avant)} → ${liste(decision, b.apres)}`).join(" ; ") + "." : " Aucune bascule : ce poids seul ne change pas la tête."}</p>
      </div>`)}</div>`}
      <${Hypotheses} r=${S} />
    </div>
    <div class="studio-panneau">
      <h2 style="margin-top:0">Et si tous les poids bougeaient à la fois ?</h2>
      <p class="studio-sous-titre">On tire ${nf(A.tirages, 0)} jeux de poids ${A.mode === "libre" ? "au hasard parmi toutes les combinaisons possibles" : "autour des vôtres"},
      et les évaluations dans leurs intervalles. Chaque case donne la probabilité qu'une option occupe ce rang.</p>
      <div class="studio-barre">
        <label>Poids tirés <select class="dl-saisie" value=${parametres.mode} onChange=${(e) => changerParametres({ mode: e.target.value })}>
          <option value="autour">autour de mes poids</option><option value="libre">sans aucune préférence</option></select></label>
        <label>Tirages <input type="number" min="200" max="50000" step="500" style="width:90px" value=${parametres.tirages}
          onChange=${(e) => changerParametres({ tirages: Number(e.target.value) })} /></label>
        <label>Graine <input type="number" style="width:90px" value=${parametres.graine} onChange=${(e) => changerParametres({ graine: Number(e.target.value) })} /></label>
        <button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" onClick=${() => changerParametres({ graine: Math.floor(Math.random() * 1e6) })}>Autre graine</button>
      </div>
      ${A.disponible ? html`<table class="studio-table"><thead><tr><th>Option</th>
        ${A.options.map((_, r) => html`<th class="n">rang ${r + 1}</th>`)}<th class="n">éliminée</th></tr></thead>
        <tbody>${A.options.map((o) => html`<tr><th scope="row">${o.libelle}</th>
          ${o.probabilite_rangs.map((p) => html`<td class="n" style=${`background:rgba(90,85,75,${(0.55 * p).toFixed(3)})`}>${pc(p, 1)}</td>`)}
          <td class="n">${o.probabilite_eliminee === null ? "—" : pc(o.probabilite_eliminee, 1)}</td></tr>`)}</tbody></table>` : html`<p>${A.raison}</p>`}
      <${Hypotheses} r=${A} ouvert=${true} />
    </div>`;
}

function Legende({ decision }) {
  return html`<div class="studio-barre">${decision.options.map((o, k) => html`<span class="studio-petit" style="display:inline-flex;align-items:center;gap:5px">
    <span style=${`display:inline-block;width:16px;height:3px;background:${serie(k)}`}></span>${o.libelle}</span>`)}</div>`;
}

/* ------------------------------------------------------------------ qu'est-ce qui devrait être différent ? */
function basculeProche(S, oid) {
  if (!S || !S.disponible) return null;
  let best = null;
  for (const c of S.criteres) for (const b of c.bascules) {
    if (!b.avant.includes(oid) || b.apres.includes(oid)) continue;
    const ecart = Math.abs(b.poids - c.poids_actuel);
    if (!best || ecart < best.ecart) best = { ...b, ecart, libelle: c.libelle, poids_actuel: c.poids_actuel };
  }
  for (const c of S.criteres) for (const b of c.bascules) {
    if (!b.apres.includes(oid) || b.avant.includes(oid)) continue;
    const ecart = Math.abs(b.poids - c.poids_actuel);
    if (!best || ecart < best.ecart) best = { ...b, avant: b.apres, apres: b.avant, ecart, libelle: c.libelle, poids_actuel: c.poids_actuel };
  }
  return best;
}

export function EtSi({ decision, analyse }) {
  if (!analyse) return html`<p class="studio-petit">Calcul en cours…</p>`;
  const C = analyse.resultat.ce_qui_devrait_changer;
  const S = analyse.resultat.sensibilite;
  return html`<div class="studio-panneau">
    <h2 style="margin-top:0">Qu'est-ce qui devrait être différent pour que je choisisse une autre option ?</h2>
    <p class="studio-sous-titre">Pour chaque option, les plus petits changements (un seul à la fois) qui la placeraient en tête de la somme pondérée,
    et ce qui l'élimine. Si ces changements vous semblent plausibles, votre choix est fragile ; s'ils sont absurdes, il est robuste.</p>
    <div class="studio-grille">${C.options.map((o) => html`<div class="studio-carte-option">
      <h3>${o.libelle}</h3>
      ${o.en_tete ? (() => { const b = basculeProche(S, o.id); return html`<p>Avec les poids et les évaluations actuels, cette option est en tête de la somme pondérée.</p>
        ${b ? html`<p><strong>Le plus petit changement d'un seul poids qui lui fait perdre cette place :</strong> « ${b.libelle} » de ${pc(b.poids_actuel)} à ${pc(b.poids, 1)} (au profit de ${liste(decision, b.apres)}).</p>` : html`<p>Aucun changement d'un seul poids ne lui fait perdre la tête.</p>`}
        <p class="studio-petit">Les autres cartes montrent à quelles conditions chaque autre option passerait devant.</p>`; })() : null}
      ${o.contraintes.length ? html`<p><strong>Éliminée par une contrainte :</strong></p><ul>${o.contraintes.map((x) => html`<li>${x.libelle} : ${nf(x.valeur, 3)}, il faudrait ${x.operateur} ${x.seuil}. Changer une contrainte, c'est changer ce que vous jugez acceptable, pas une préférence.</li>`)}</ul>` : null}
      ${o.dominee_par.length ? html`<p>Dominée (au moins aussi bien partout, mieux quelque part) par ${liste(decision, o.dominee_par)} : aucun poids ne peut la faire passer devant cette option.</p>` : null}
      ${!o.en_tete && o.poids.length ? html`<p><strong>Un seul poids change${o.contraintes.length ? " (si la contrainte était levée)" : ""} :</strong></p><ul>${o.poids.slice(0, 3).map((x) => html`<li>« ${x.libelle} » de ${pc(x.poids_actuel)} à ${pc(x.poids_necessaire, 1)}</li>`)}</ul>` : null}
      ${!o.en_tete && !o.poids.length && !o.contraintes.length ? html`<p>Aucun changement d'un seul poids ne suffit ; seule une combinaison de poids le pourrait (voir les tirages de poids).</p>` : null}
      ${!o.en_tete && o.evaluations.length ? html`<p><strong>Une seule évaluation change${o.contraintes.length ? " (si la contrainte était levée)" : ""} :</strong></p><ul>${o.evaluations.map((x) => html`<li>« ${x.libelle} » : ${x.atteignable ? html`de ${nf(x.valeur_actuelle, 3)} à ${nf(x.valeur_necessaire, 3)}${x.unite ? " " + x.unite : ""}${x.hors_plage ? html` <em>(au-delà de la meilleure valeur observée : peu réaliste ?)</em>` : ""}` : "aucune valeur possible ne suffit"}</li>`)}</ul>` : null}
      ${o.atouts.length ? html`<p><strong>Ses atouts face à l'option en tête :</strong> ${o.atouts.map((x) => x.libelle).join(", ")}.</p>` : null}
      ${o.a_discuter.length ? html`<p><strong>À discuter :</strong></p><ul>${o.a_discuter.map((x) => html`<li>${x.libelle} : ${x.valeur}</li>`)}</ul>` : null}
    </div>`)}</div>
    <${Hypotheses} r=${C} ouvert=${true} />
  </div>`;
}
