// Strategy Lab : partir d'un objectif lointain, explorer plusieurs chemins,
// voir les dépendances, les étapes qui gardent des options ouvertes, et comparer
// une stratégie optimisée pour un futur à une stratégie robuste.
// Routes : #/strategie, #/strategie/exemple/<nom>, #/strategie/<id>
import { render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Page, EnTete, Note } from "@ui/composants.js";
import { formatNombre } from "@ui/graphiques.js";
import { html, nf, pc, copie, Hypotheses, Avertissements, Onglets, serie, Bouton, creerRattache, RetourDossier } from "@modules/studio/commun.js";
import { chargerStyleStudio } from "@modules/studio/matrice.js";

/** Titre de la Note d'alertes : « N trajectoires dépassent une ressource » quand c'est le cas. */
const titreAlertes = (l) => {
  if (!l || l.length < 2) return undefined;
  const res = l.filter((a) => /charge supérieure|budget dépassé/.test(a));
  if (res.length !== l.length) return `${l.length} points d'attention`;
  const n = new Set(res.map((a) => (a.match(/^«\s*([^»]+?)\s*»/) || [a])[1] || a)).size; // trajectoires distinctes
  return n > 1 ? `${n} trajectoires dépassent une ressource` : "Une trajectoire dépasse une ressource";
};

/** Stratégie minimale valide, reprise d'un dossier si possible. */
const VIDE = (dos) => ({
  fictif: true, titre: (dos && dos.question) || "Nouvelle stratégie", objectif_lointain: (dos && (dos.objectif || dos.question)) || "",
  horizon_mois: 60, objectifs: [], capacites: [],
  etapes: [{ id: "e1", libelle: "Première étape", duree_mois: 1 }],
  trajectoires: [{ id: "t1", libelle: "Trajectoire 1", etapes: ["e1"] }],
});

const ONGLETS = [
  ["objectif", "Objectif et capacités"], ["dependances", "Dépendances"], ["trajectoires", "Trajectoires"],
  ["rebours", "Planification à rebours"], ["ressources", "Ressources"], ["options", "Options et réévaluations"],
  ["robuste", "Robuste ou optimisée ?"], ["json", "Structure"],
];
const HORIZONS = [[6, "6 mois"], [12, "1 an"], [36, "3 ans"], [60, "5 ans"]];

const libE = (d, id) => (d.etapes.find((e) => e.id === id) || { libelle: id }).libelle;
const libT = (d, id) => ((d.trajectoires || []).find((t) => t.id === id) || { libelle: id }).libelle;
const libC = (d, id) => ((d.capacites || []).find((c) => c.id === id) || { libelle: id }).libelle;

/* ------------------------------------------------------------------ objectif */
function Objectif({ d, R }) {
  const objs = d.objectifs || [];
  const enfants = (p) => objs.filter((o) => (o.parent || null) === p);
  const parObj = (R.decomposition && R.decomposition.etapes_par_objectif) || {};
  const Noeud = ({ o }) => html`<li><strong>${o.libelle}</strong> ${o.echeance_mois != null ? html`<span class="studio-pastille">mois ${o.echeance_mois}</span>` : null}
    ${o.critere_reussite ? html`<div class="studio-petit">Critère de réussite : ${o.critere_reussite}</div>` : null}
    ${(parObj[o.id] || []).length ? html`<div class="studio-petit">Étapes qui y contribuent : ${parObj[o.id].map((e) => libE(d, e)).join(", ")}</div>` : null}
    ${enfants(o.id).length ? html`<ul>${enfants(o.id).map((x) => html`<${Noeud} o=${x} />`)}</ul>` : null}</li>`;
  const C = R.capacites;
  return html`<div class="studio-grille">
    <div class="studio-panneau"><h2 style="margin-top:0">Décomposition de l'objectif</h2>
      <p class="studio-sous-titre">${d.objectif_lointain}</p>
      <ul>${enfants(null).map((o) => html`<${Noeud} o=${o} />`)}</ul>
      <${Avertissements} liste=${R.decomposition ? R.decomposition.avertissements : []} /></div>
    <div class="studio-panneau"><h2 style="margin-top:0">Cartographie des capacités</h2>
      <table class="studio-table"><thead><tr><th>Capacité</th><th class="n">Actuel</th><th class="n">Requis</th><th>Écart</th><th>Prérequis</th></tr></thead>
        <tbody>${(d.capacites || []).map((c) => html`<tr><td>${c.libelle}</td><td class="n">${c.niveau_actuel}</td><td class="n">${c.niveau_requis}</td>
          <td>${"●".repeat(Math.max(0, c.niveau_requis - c.niveau_actuel))}</td><td class="studio-petit">${(c.prerequis || []).map((p) => libC(d, p)).join(", ") || "—"}</td></tr>`)}</tbody></table>
      ${C && C.fondatrices.length ? html`<p class="studio-petit">Capacités fondatrices (d'autres en dépendent) : ${C.fondatrices.map((x) => `${libC(d, x)} → ${C.descendants[x].map((y) => libC(d, y)).join(", ")}`).join(" ; ")}.
        Les travailler tôt débloque la suite.</p>` : null}
    </div></div>`;
}

/* ------------------------------------------------------------------ graphe des dépendances */
function Dependances({ d, R }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; if (!el || !window.d3) return;
    const d3 = window.d3; el.innerHTML = "";
    const plan = Object.fromEntries(R.planification.etapes.map((e) => [e.id, e]));
    const opt = Object.fromEntries(R.optionalite.map((o) => [o.id, o]));
    const horizon = Math.max(R.planification.echeance_mois, R.planification.fin_au_plus_tot);
    // Couloirs : une ligne par étape, triées par début au plus tôt (ordre stable de saisie à égalité).
    const ordre = [...d.etapes].sort((a, b) => plan[a.id].debut_au_plus_tot - plan[b.id].debut_au_plus_tot);
    const L = 1100, H = 60 + ordre.length * 46, m = { g: 20, d: 240, h: 30 };
    const x = d3.scaleLinear().domain([0, horizon]).range([m.g, L - m.d]);
    const y = (id) => m.h + 20 + ordre.findIndex((e) => e.id === id) * 46;
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${L} ${H}`).attr("role", "img").attr("aria-label", "Dépendances entre étapes");
    svg.append("defs").append("marker").attr("id", "fleche").attr("viewBox", "0 0 10 10").attr("refX", 9).attr("refY", 5)
      .attr("markerWidth", 7).attr("markerHeight", 7).attr("orient", "auto").append("path").attr("d", "M0,0L10,5L0,10Z").attr("fill", "var(--encre-3)");
    HORIZONS.forEach(([mo, lib]) => {
      if (mo > horizon) return;
      svg.append("line").attr("x1", x(mo)).attr("x2", x(mo)).attr("y1", m.h).attr("y2", H).attr("stroke", "var(--trait)").attr("stroke-dasharray", "2 3");
      svg.append("text").attr("x", x(mo)).attr("y", m.h - 8).attr("text-anchor", "middle").text(lib);
    });
    R.liens.forEach((l) => {
      const a = plan[l.source], b = plan[l.cible];
      const xa = x(a.fin_au_plus_tot), xb = x(b.debut_au_plus_tot);
      svg.append("path").attr("d", `M${xa},${y(l.source)}C${xa + 30},${y(l.source)} ${xb - 30},${y(l.cible)} ${xb},${y(l.cible)}`)
        .attr("fill", "none").attr("stroke", "var(--encre-3)").attr("marker-end", "url(#fleche)");
    });
    ordre.forEach((e) => {
      const p = plan[e.id], g = svg.append("g");
      const x0 = x(p.debut_au_plus_tot), x1 = Math.max(x(p.fin_au_plus_tot), x0 + 8);
      if (e.type === "decision") {
        g.append("path").attr("d", `M${x0},${y(e.id)}L${x0 + 9},${y(e.id) - 9}L${x1 - 9 > x0 + 9 ? x1 - 9 : x0 + 9},${y(e.id) - 9}L${x1},${y(e.id)}L${x1 - 9 > x0 + 9 ? x1 - 9 : x0 + 9},${y(e.id) + 9}L${x0 + 9},${y(e.id) + 9}Z`)
          .attr("fill", "var(--surface)").attr("stroke", "var(--encre)").attr("stroke-width", e.reversible === false ? 2.2 : 1);
      } else {
        g.append("rect").attr("x", x0).attr("y", y(e.id) - 8).attr("width", x1 - x0).attr("height", 16).attr("rx", 3)
          .attr("fill", "var(--surface-2)").attr("stroke", "var(--encre-3)").attr("stroke-width", e.reversible === false ? 2.2 : 1);
      }
      const o = opt[e.id];
      g.append("text").attr("x", x1 + 8).attr("y", y(e.id) + 4)
        .text(`${e.libelle}${e.reversible === false ? " · irréversible" : ""}${o && o.charniere ? " · charnière" : ""}`);
    });
  }, [d, R]);
  return html`<div class="studio-panneau">
    <h2 style="margin-top:0">Dépendances entre étapes et décisions</h2>
    <p class="studio-sous-titre">Chaque barre est placée au plus tôt ; une flèche signifie « il faut avoir terminé ceci avant ». Hexagone = décision ; trait épais = difficilement réversible ;
    « charnière » = étape commune à la plupart des trajectoires (elle ne ferme presque rien).</p>
    <div class="studio-graphe" ref=${ref}></div>
    ${R.decisions.length ? html`<h3>Dépendances entre décisions</h3><ul>${R.decisions.map((x) => html`<li><strong>${x.libelle}</strong>${x.reversible === false ? " (irréversible)" : ""}
      ${x.depend_de.length ? ` — dépend de : ${x.depend_de.map((i) => libE(d, i)).join(", ")}` : " — ne dépend d'aucune autre décision"}${x.condition_abandon ? html`<div class="studio-petit">Condition d'abandon : ${x.condition_abandon}</div>` : null}</li>`)}</ul>` : null}
  </div>`;
}

/* ------------------------------------------------------------------ trajectoires */
function Trajectoires({ d, R, maj }) {
  const trajs = d.trajectoires || [];
  const [sel, setSel] = useState(trajs[0] && trajs[0].id);
  const Hz = (R.horizons || []).find((h) => h.trajectoire === sel);
  const caps = d.capacites || [];
  return html`<div class="studio-panneau">
    <h2 style="margin-top:0">Plusieurs chemins vers l'objectif</h2>
    <p class="studio-sous-titre">Cochez les étapes de chaque trajectoire. Les niveaux de capacités supposent que chaque étape est faite au plus tôt et réussie.</p>
    <div style="overflow-x:auto"><table class="studio-table"><thead><tr><th>Étape</th>${trajs.map((t) => html`<th>${t.libelle}</th>`)}</tr></thead>
      <tbody>${d.etapes.map((e) => html`<tr><td>${e.libelle}${e.type === "decision" ? html` <span class="studio-pastille">décision</span>` : null}</td>
        ${trajs.map((t, k) => html`<td><input type="checkbox" checked=${t.etapes.includes(e.id)} aria-label=${`${e.libelle} dans ${t.libelle}`}
          onChange=${(ev) => maj((x) => { const tt = x.trajectoires[k]; tt.etapes = ev.target.checked ? [...tt.etapes, e.id] : tt.etapes.filter((i) => i !== e.id); })} /></td>`)}</tr>`)}</tbody></table></div>
    <h3>Où en serait-on à chaque horizon ?</h3>
    <div class="studio-barre">${trajs.map((t) => html`<button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" aria-pressed=${sel === t.id} onClick=${() => setSel(t.id)}>${t.libelle}</button>`)}</div>
    ${Hz ? html`<p class="studio-petit">${(trajs.find((t) => t.id === sel) || {}).description || ""}</p>
      <table class="studio-table"><thead><tr><th>Capacité (requis)</th>${Hz.horizons.map((h) => html`<th class="n">${h.libelle}</th>`)}</tr></thead>
      <tbody>${caps.map((c) => html`<tr><td>${c.libelle} (${c.niveau_requis})</td>${Hz.horizons.map((h) => html`<td class="n">${nf(h.niveaux[c.id], 1)}${h.manques.includes(c.id) ? "" : " ✓"}</td>`)}</tr>`)}
        <tr><td class="studio-petit">Étapes terminées</td>${Hz.horizons.map((h) => html`<td class="n studio-petit">${h.etapes_faites.length}</td>`)}</tr></tbody></table>
      <p class="studio-petit">✓ = niveau requis atteint.</p>` : null}
  </div>`;
}

/* ------------------------------------------------------------------ planification à rebours */
function Rebours({ d, R, maj }) {
  const P = R.planification;
  return html`<div class="studio-panneau">
    <h2 style="margin-top:0">Planification à rebours</h2>
    <p class="studio-sous-titre">Depuis l'échéance (mois ${nf(P.echeance_mois, 0)}), on remonte : chaque étape a une date de début au plus tard. L'écart avec le début au plus tôt est sa marge.
    Le plus long enchaînement (${P.chemin_critique.map((i) => libE(d, i)).join(" → ")}) fixe la fin au plus tôt : mois ${nf(P.fin_au_plus_tot, 1)}.</p>
    <table class="studio-table"><thead><tr><th>Étape</th><th class="n">Durée (mois)</th><th class="n">Début au plus tôt</th><th class="n">Début au plus tard</th><th class="n">Marge</th><th></th></tr></thead>
      <tbody>${P.etapes.map((e) => { const k = d.etapes.findIndex((x) => x.id === e.id); return html`<tr>
        <td>${e.libelle}</td>
        <td class="n"><input type="number" min="0" step="1" value=${d.etapes[k].duree_mois} onChange=${(ev) => maj((x) => { x.etapes[k].duree_mois = Number(ev.target.value); })} /></td>
        <td class="n">${nf(e.debut_au_plus_tot, 1)}</td><td class="n">${nf(e.debut_au_plus_tard, 1)}</td><td class="n">${nf(e.marge, 1)}</td>
        <td class="studio-petit">${e.impossible ? "hors délai" : e.critique ? "aucune marge" : P.chemin_critique.includes(e.id) ? "chemin le plus long" : ""}</td></tr>`; })}</tbody></table>
    <${Avertissements} liste=${P.avertissements} />
    <p class="studio-petit">Une marge de quelques mois paraît confortable ; mais les durées réelles dépassent souvent les estimations. Où placeriez-vous une marge de sécurité ?</p>
  </div>`;
}

/* ------------------------------------------------------------------ ressources */
function GrapheCharge({ c }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; if (!el || !window.d3) return;
    const d3 = window.d3; el.innerHTML = "";
    const L = 700, H = 170, m = { g: 40, d: 10, h: 10, b: 26 };
    const v = c.heures_par_mois;
    const x = d3.scaleBand().domain(v.map((_, i) => i)).range([m.g, L - m.d]).padding(0.1);
    const y = d3.scaleLinear().domain([0, Math.max(d3.max(v), c.capacite_heures || 0) * 1.1 || 1]).range([H - m.b, m.h]);
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${L} ${H}`).attr("role", "img").attr("aria-label", "Charge mensuelle en heures");
    svg.selectAll("rect").data(v).join("rect").attr("x", (_, i) => x(i)).attr("width", x.bandwidth()).attr("y", (h) => y(h)).attr("height", (h) => y(0) - y(h))
      .attr("fill", (h) => (c.capacite_heures && h > c.capacite_heures ? "var(--alerte)" : "var(--encre-3)"));
    svg.append("g").attr("class", "axe").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(v.map((_, i) => i).filter((i) => i % 6 === 0)));
    svg.append("g").attr("class", "axe").attr("transform", `translate(${m.g},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => formatNombre(v)));
    svg.append("text").attr("x", m.g + 4).attr("y", m.h + 9).attr("class", "studio-axe-titre").text("heures par mois");
    if (c.capacite_heures) {
      svg.append("line").attr("x1", m.g).attr("x2", L - m.d).attr("y1", y(c.capacite_heures)).attr("y2", y(c.capacite_heures)).attr("stroke", "var(--encre)").attr("stroke-dasharray", "4 3");
      svg.append("text").attr("x", L - m.d).attr("y", y(c.capacite_heures) - 4).attr("text-anchor", "end").text(`heures disponibles (${c.capacite_heures})`);
    }
  }, [c]);
  return html`<div class="studio-graphe" ref=${ref}></div>`;
}

function Ressources({ d, R, maj }) {
  const res = d.ressources || {};
  return html`<div class="studio-panneau">
    <h2 style="margin-top:0">Ressources : temps et argent</h2>
    <div class="studio-barre">
      <label class="studio-petit">Heures disponibles par mois <input type="number" style="width:80px" value=${res.heures_par_mois ?? ""} onChange=${(e) => maj((x) => { x.ressources = { ...(x.ressources || {}), heures_par_mois: Number(e.target.value) }; })} /></label>
      <label class="studio-petit">Budget total (€) <input type="number" style="width:100px" value=${res.budget_euros ?? ""} onChange=${(e) => maj((x) => { x.ressources = { ...(x.ressources || {}), budget_euros: Number(e.target.value) }; })} /></label>
    </div>
    ${(d.trajectoires || []).map((t) => { const c = R.charges[t.id]; return html`<h3>${t.libelle}</h3>
      <${GrapheCharge} c=${c} />
      <p class="studio-petit">${nf(c.total_heures, 0)} heures et ${nf(c.total_euros, 0)} € au total${c.budget_euros ? ` (budget ${nf(c.budget_euros, 0)} €${c.budget_depasse ? ", dépassé" : ""})` : ""}.
        ${c.mois_en_surcharge.length ? ` Surcharge aux mois ${c.mois_en_surcharge.join(", ")} (en gris foncé-orangé) : étaler, décaler ou renoncer.` : " Aucune surcharge au plus tôt."}</p>`; })}
    <p class="studio-petit">Coût d'opportunité : chaque heure consacrée à une trajectoire n'ira pas à une autre. Voir « Robuste ou optimisée ? » pour ce que chaque choix fait abandonner.</p>
  </div>`;
}

/* ------------------------------------------------------------------ options */
function Options({ d, R }) {
  const rob = R.robustesse, vo = rob && rob.valeur_option;
  return html`<div class="studio-panneau">
    <h2 style="margin-top:0">Les étapes qui gardent des portes ouvertes</h2>
    <p class="studio-sous-titre">Une étape présente dans beaucoup de trajectoires peut être faite sans savoir encore quel chemin on prendra. Une étape irréversible, elle, ferme des portes : elle mérite plus d'information avant d'être engagée.</p>
    <table class="studio-table"><thead><tr><th>Étape</th><th class="n">Trajectoires qui la contiennent</th><th class="n">Étapes qu'elle rend possibles</th><th>Réversible</th><th></th></tr></thead>
      <tbody>${d.etapes.map((e) => { const o = R.optionalite.find((x) => x.id === e.id); return html`<tr><td>${e.libelle}</td>
        <td class="n" title=${o.trajectoires_accessibles.map((t) => libT(d, t)).join(", ")}>${o.nb_trajectoires} / ${(d.trajectoires || []).length}</td>
        <td class="n" title=${o.ouvre.map((i) => libE(d, i)).join(", ")}>${o.nb_ouvre}</td><td>${o.reversible === false ? "non" : "oui"}</td>
        <td class="studio-petit">${o.charniere ? "charnière" : ""}</td></tr>`; })}</tbody></table>
    ${vo ? html`<h3>Combien vaut le fait de garder des options ?</h3>
      <p>${(d.flexibilite && d.flexibilite.explication) || ""}</p>
      <p>S'engager dès maintenant dans la meilleure trajectoire (en moyenne) : <strong>${nf(vo.decider_maintenant)}</strong>.
        Faire le tronc commun (${vo.tronc_commun.map((i) => libE(d, i)).join(", ")}) puis choisir au mois ${vo.point_de_choix_mois} : <strong>${nf(vo.attendre)}</strong>.
        Garder les options ouvertes vaut donc ${nf(vo.valeur_attente)} point(s) ici ; cela reste vrai tant que le coût du retard reste sous ${nf(vo.cout_attente_seuil)}.</p>
      <p class="studio-petit">Intuition : attendre d'en savoir plus n'a de valeur que si ce que l'on apprendra peut changer le choix. Plus les futurs sont contrastés et plus l'engagement est irréversible, plus la flexibilité vaut cher ; si une trajectoire est la meilleure dans tous les futurs, attendre ne vaut rien.</p>` : null}
    <h3>Points de réévaluation et conditions d'abandon</h3>
    <ul>${R.reevaluations.map((r) => html`<li><strong>Mois ${r.mois}</strong> — ${r.libelle}${r.condition_abandon ? html`<div class="studio-petit">Abandon ou révision si : ${r.condition_abandon}</div>` : null}</li>`)}</ul>
    <p class="studio-petit">Fixer la condition d'abandon avant de commencer protège de l'escalade d'engagement : après avoir investi, on a tendance à continuer « pour ne pas avoir perdu ».</p>
  </div>`;
}

/* ------------------------------------------------------------------ robuste / optimisée */
function Robuste({ d, R, maj }) {
  const rob = R.robustesse;
  if (!rob) return html`<div class="studio-panneau"><p>Ajoutez des scénarios et des évaluations trajectoires × scénarios pour comparer.</p></div>`;
  const sc = d.scenarios, tr = rob.table.options, C = rob.criteres;
  return html`<div class="studio-panneau">
    <h2 style="margin-top:0">Optimiser pour un futur, ou résister à plusieurs ?</h2>
    <p class="studio-sous-titre">Valeurs : ${d.unite_evaluations || "évaluations"} — des jugements, modifiables.</p>
    <table class="studio-table"><thead><tr><th>Trajectoire</th>${sc.map((s) => html`<th class="n">${s.libelle}</th>`)}<th class="n">Pire cas</th><th class="n">Regret max.</th>${C.valeur_esperee ? html`<th class="n">Moyenne pondérée</th>` : null}</tr></thead>
      <tbody>${tr.map((t, i) => html`<tr><th scope="row">${libT(d, t)}</th>
        ${sc.map((s) => html`<td class="n"><input type="number" value=${d.evaluations[t][s.id]} onChange=${(e) => maj((x) => { x.evaluations[t][s.id] = Number(e.target.value); })} /></td>`)}
        <td class="n">${nf(C.maximin.valeurs[i])}</td><td class="n">${nf(C.regret.max[i])}</td>${C.valeur_esperee ? html`<td class="n">${nf(C.valeur_esperee.valeurs[i])}</td>` : null}</tr>`)}
        ${d.probabilites ? html`<tr><th scope="row">Probabilité ${d.statut_probabilites ? html`<span class="studio-pastille">${d.statut_probabilites}</span>` : null}</th>
          ${d.probabilites.map((p, k) => html`<td class="n"><input type="number" min="0" max="1" step="0.05" value=${p} onChange=${(e) => maj((x) => { x.probabilites[k] = Number(e.target.value); })} /></td>`)}<td colspan="3"></td></tr>` : null}
      </tbody></table>
    <h3>Stratégies optimisées pour un seul futur</h3>
    <ul>${rob.optimisees.map((o) => html`<li>Si l'on parie sur « ${sc.find((s) => s.id === o.scenario).libelle} » : ${libT(d, o.trajectoire)}.
      Regret si un autre futur arrive : ${Object.entries(o.regret_ailleurs).map(([s, v]) => `${sc.find((x) => x.id === s).libelle} ${nf(v)}`).join(", ")}.</li>`)}</ul>
    <h3>Stratégies robustes</h3>
    <p>Regret maximal le plus faible : <strong>${rob.robuste_regret.map((t) => libT(d, t)).join(", ")}</strong> ; meilleur pire cas : <strong>${rob.robuste_maximin.map((t) => libT(d, t)).join(", ")}</strong>.
      Une stratégie robuste est rarement la meilleure dans un futur donné ; elle évite surtout d'être très mauvaise dans l'un d'eux.</p>
    ${rob.cout_opportunite ? html`<p class="studio-petit">Coût d'opportunité (en moyenne pondérée) : ce que l'on abandonne en choisissant chaque trajectoire plutôt que la meilleure des autres —
      ${tr.map((t) => `${libT(d, t)} ${rob.cout_opportunite[t] <= 0 ? "aucun" : nf(rob.cout_opportunite[t])}`).join(" ; ")}.</p>` : null}
  </div>`;
}

function Structure({ d, changer }) {
  const [brut, setBrut] = useState(null);
  return html`<div class="studio-panneau"><h2 style="margin-top:0">Structure complète (JSON)</h2>
    <p class="studio-petit">Objectifs, capacités, étapes (durée, heures, euros, prérequis, apports, réversibilité, condition d'abandon, réévaluation), trajectoires, scénarios.</p>
    <textarea class="studio-code" style="min-height:480px" value=${brut ?? JSON.stringify(d, null, 2)} onInput=${(e) => setBrut(e.target.value)}></textarea>
    <button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" onClick=${() => { try { changer(JSON.parse(brut ?? JSON.stringify(d))); setBrut(null); } catch (e) { alert("JSON invalide : " + e.message); } }}>Appliquer</button></div>`;
}

/* ------------------------------------------------------------------ coquille */
function Lab({ ctx, depart, idInitial }) {
  const [d, setD] = useState(depart);
  const [id, setId] = useState(idInitial);
  const [r, setR] = useState(null);
  const [err, setErr] = useState(null);
  const [onglet, setOnglet] = useState("objectif");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let annule = false;
    const t = setTimeout(() => ctx.api.post("/api/strategie/analyse", d).then((x) => { if (!annule) { setR(x); setErr(null); } })
      .catch((e) => { if (!annule) setErr(String(e.message || e)); }), 200);
    return () => { annule = true; clearTimeout(t); };
  }, [JSON.stringify(d)]);
  const changer = (nd) => { setD(nd); setMsg("Modifications non enregistrées."); };
  const maj = (f) => { const x = copie(d); f(x); changer(x); };
  const enregistrer = async () => {
    try {
      const x = id ? await ctx.api.put(`/api/documents/strategie/${id}`, d) : await ctx.api.post("/api/documents/strategie", d);
      if (!id && d.dossier) await ctx.api.post(`/api/dossiers/${encodeURIComponent(d.dossier)}/liens`, { genre: "strategie", id: x.id });
      setId(x.id); setMsg(`Enregistré (révision ${x.revision}).`);
      if (!id) history.replaceState(null, "", `#/strategie/${x.id}`);
    } catch (e) { setMsg("Échec : " + e.message); }
  };
  const R = r && r.resultat;
  const vues = { objectif: Objectif, dependances: Dependances, trajectoires: Trajectoires, rebours: Rebours, ressources: Ressources, options: Options, robuste: Robuste };
  const V = vues[onglet];
  const surtitre = ["Strategy Lab", d.fictif ? "données fictives" : null, d.personnage].filter(Boolean).join(" · ");
  return html`<${Page} largeur="large" classe="strategie">
    <${EnTete} surtitre=${surtitre} titre=${d.titre || "Stratégie sans titre"} chapeau=${d.objectif_lointain}
      actions=${html`${d.dossier ? html`<${RetourDossier} dossier=${d.dossier} />` : html`<${Bouton} variante="discret" href="#/strategie">Toutes les stratégies</${Bouton}>`}
        <${Bouton} variante="secondaire" surClic=${enregistrer}>Enregistrer</${Bouton}>`}>
      ${msg ? html`<p class="meta" aria-live="polite">${msg}</p>` : null}
    </${EnTete}>
    <${Onglets} onglets=${ONGLETS} actif=${onglet} choisir=${setOnglet} />
    ${err ? html`<${Note} type="attention">${err}</${Note}>` : null}
    ${onglet === "json" ? html`<${Structure} d=${d} changer=${changer} />` : R ? html`<${V} d=${d} R=${R} maj=${maj} />` : html`<p class="studio-petit">Calcul…</p>`}
    ${r ? html`<${Avertissements} liste=${onglet === "rebours" ? [] : r.avertissements} titre=${titreAlertes(r.avertissements)} /><${Hypotheses} r=${r} />` : null}
  </${Page}>`;
}

function Accueil({ ctx }) {
  const [ex, setEx] = useState([]);
  const [docs, setDocs] = useState([]);
  const [dos, setDos] = useState(null);
  const [erreur, setErreur] = useState(null);
  const dossier = ctx.route.requete.get("dossier");
  useEffect(() => {
    ctx.api.get("/api/strategie/exemples").then(setEx).catch(() => {});
    ctx.api.get("/api/documents/strategie").then(setDocs).catch(() => {});
    if (dossier) ctx.api.get(`/api/dossiers/${encodeURIComponent(dossier)}`).then(setDos).catch((e) => setErreur(String(e.message || e)));
  }, [dossier]);
  const creer = async (contenu) => {
    try { ctx.naviguer("strategie/" + await creerRattache(ctx.api, "strategie", contenu, dossier)); }
    catch (e) { setErreur(String(e.message || e)); }
  };
  const copieExemple = async (nom) => creer(await ctx.api.get(`/api/strategie/exemples/${encodeURIComponent(nom)}`));
  return html`<${Page} classe="strategie">
    <${EnTete} surtitre="Atelier · Strategy Lab" titre="Partir d'un objectif lointain"
      chapeau="Explorer plusieurs chemins sur 6 mois, 1 an, 3 ans et 5 ans ; voir ce qui dépend de quoi et ce qui garde des portes ouvertes ; comparer une stratégie taillée pour un futur à une stratégie qui résiste à plusieurs."
      actions=${html`${dossier ? html`<${RetourDossier} dossier=${dossier} />` : null}<${Bouton} surClic=${() => creer(VIDE(dos && dos.contenu))}>${dossier ? "Nouvelle stratégie pour ce dossier" : "Nouvelle stratégie"}</${Bouton}>`} />
    ${dossier ? html`<${Note} titre="Rattachement.">La stratégie créée sera rattachée au dossier ${dos ? html`« ${dos.contenu.question} »` : dossier}.</${Note}>` : null}
    ${erreur ? html`<${Note} type="attention">${erreur}</${Note}>` : null}
    <div class="studio-accueil"><div>
    ${ex.length ? html`<h2 class="studio-titre-section">Exemples fictifs</h2>
      <ul class="studio-liste">${ex.map((e) => html`<li>${dossier
        ? html`<a href="#" onClick=${(ev) => { ev.preventDefault(); copieExemple(e.nom); }}>
            <span class="studio-liste-titre">${e.objectif || e.titre}</span><span class="meta">${e.titre} · fictif · une copie sera rattachée au dossier</span></a>`
        : html`<a href=${"#/strategie/exemple/" + e.nom}>
            <span class="studio-liste-titre">${e.objectif || e.titre}</span><span class="meta">${e.titre} · fictif</span></a>`}</li>`)}</ul>` : null}
    <h2 class="studio-titre-section">Stratégies enregistrées</h2>
    ${docs.length ? html`<ul class="studio-liste">${docs.map((x) => html`<li><a href=${"#/strategie/" + x.id}>
        <span class="studio-liste-titre">${x.contenu.titre || x.id}</span>
        <span class="meta">révision ${x.revision}${x.modifie ? " · " + new Date(x.modifie).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : ""}</span></a></li>`)}</ul>`
      : html`<p class="meta">Aucune. Partez d'un exemple et enregistrez votre version.</p>`}
    </div>
    <aside>
      <h2 class="studio-titre-section studio-titre-section--aside">Par où commencer ?</h2>
      <ol class="studio-etapes studio-prose">
        <li><strong>Décomposer</strong> l'objectif lointain en objectifs intermédiaires vérifiables.</li>
        <li><strong>Lister</strong> les capacités qui manquent et les étapes qui les construisent.</li>
        <li><strong>Esquisser</strong> deux ou trois trajectoires réellement différentes.</li>
        <li><strong>Confronter</strong> chacune à plusieurs futurs : laquelle résiste, laquelle garde des portes ouvertes ?</li>
        <li><strong>Fixer</strong> des dates de réévaluation et des conditions d'abandon, avant de commencer.</li>
      </ol>
    </aside></div>
  </${Page}>`;
}

export async function monter(racine, ctx) {
  chargerStyleStudio();
  const [a, b] = ctx.route.segments;
  let vue;
  try {
    if (!a) vue = html`<${Accueil} ctx=${ctx} />`;
    else if (a === "exemple") vue = html`<${Lab} ctx=${ctx} depart=${await ctx.api.get(`/api/strategie/exemples/${encodeURIComponent(b)}`)} idInitial=${null} />`;
    else { const doc = await ctx.api.get(`/api/documents/strategie/${encodeURIComponent(a)}`); vue = html`<${Lab} ctx=${ctx} depart=${doc.contenu} idInitial=${doc.id} />`; }
  } catch (e) { vue = html`<${Page} classe="strategie"><${EnTete} surtitre="Strategy Lab" titre="Stratégie introuvable" />
    <${Note} type="attention">${String(e.message || e)}</${Note}><p><a href="#/strategie">Retour</a></p></${Page}>`; }
  render(vue, racine);
  return () => render(null, racine);
}
