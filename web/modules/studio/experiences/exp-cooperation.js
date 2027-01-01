// Expérience 8 — Coopération et compétition : dilemme du prisonnier itéré.
import { html, nf, pc } from "../commun.js";
import { monterDefinition, Curseur, Courbes } from "./cadre.js";

const STRAT = ["cooperant", "traitre", "donnant", "genereux", "mefiant", "rancunier", "pavlov", "hasard"];
const LIB = { cooperant: "Toujours coopérer", traitre: "Toujours trahir", donnant: "Donnant-donnant", genereux: "Donnant-donnant généreux",
  mefiant: "Donnant-donnant méfiant", rancunier: "Rancunier", pavlov: "Gagne-reste, perd-change", hasard: "Au hasard" };

const rangs = (scores) => scores.map((s) => 1 + scores.filter((x) => x > s + 1e-9).length);

const DEF = {
  numero: 8,
  titre: "Coopérer ou trahir, quand on se recroise",
  probleme: html`<p>Deux personnes choisissent en même temps de coopérer ou de trahir. Trahir un coopérant rapporte le plus (T), coopérer
    ensemble rapporte bien (R), trahir ensemble peu (P), être trahi rien (S). Sur un seul coup, trahir est toujours plus payant pour soi…
    et pourtant, deux traîtres s'en sortent moins bien que deux coopérants.</p>
    <p>Que se passe-t-il quand on rejoue souvent avec les mêmes personnes ? On organise un tournoi où chaque stratégie affronte toutes
    les autres (et elle-même), puis on laisse évoluer une population où les stratégies qui gagnent se répandent.</p>`,
  prediction: {
    question: "Dans ce tournoi, quelle stratégie obtiendra le meilleur score moyen ?",
    choix: ["Toujours trahir", "Donnant-donnant", "Rancunier", "Gagne-reste, perd-change", "Toujours coopérer"],
    verdict: (p, r) => {
      const S = r.resultat.strategies, m = Math.max(...S.map((s) => s.score_moyen));
      const gagnantes = S.filter((s) => s.score_moyen >= m - 1e-9).map((s) => s.libelle);
      return gagnantes.includes(p) ? `Bien vu : ${p} obtient le meilleur score avec ces paramètres. Changez le bruit ou la liste des stratégies : est-ce toujours le cas ?`
        : `Ici, c'est ${gagnantes.join(", ")} qui l'emporte. Qu'est-ce qui, dans les règles, l'avantage ?`;
    },
  },
  parametres: { tours: 100, bruit: 0, repetitions: 3, T: 5, generations: 80, graine: 12345, strategies: [...STRAT] },
  controles: (p, fixer) => html`
    <${Curseur} lib="Tours par partie (l'avenir partagé)" v=${p.tours} min=${1} max=${300} pas=${1} fixer=${fixer("tours")} format=${(x) => nf(x, 0)} />
    <${Curseur} lib="Bruit (probabilité qu'un coup soit mal exécuté)" v=${p.bruit} min=${0} max=${0.2} pas=${0.01} fixer=${fixer("bruit")} format=${(x) => pc(x)} />
    <${Curseur} lib="Tentation T (gain de la trahison d'un coopérant ; R = 3, P = 1, S = 0)" v=${p.T} min=${3.5} max=${10} pas=${0.5} fixer=${fixer("T")} format=${(x) => nf(x, 1)} />
    <${Curseur} lib="Parties par paire" v=${p.repetitions} min=${1} max=${10} pas=${1} fixer=${fixer("repetitions")} format=${(x) => nf(x, 0)} />
    <div class="studio-champ"><span>Stratégies présentes</span>${STRAT.map((s) => html`<label class="studio-petit" style="display:block"><input type="checkbox" checked=${p.strategies.includes(s)}
      onChange=${(e) => fixer("strategies")(e.target.checked ? STRAT.filter((x) => x === s || p.strategies.includes(x)) : p.strategies.filter((x) => x !== s))} /> ${LIB[s]}</label>`)}</div>
    <label class="studio-petit">Graine <input type="number" style="width:90px" value=${p.graine} onChange=${(e) => fixer("graine")(Number(e.target.value))} /></label>`,
  lancer: (api, p) => api.post("/api/decision/experiences/cooperation", {
    tours: p.tours, bruit: p.bruit, repetitions: p.repetitions, generations: p.generations, graine: p.graine,
    strategies: p.strategies, gains: { T: p.T, R: 3, P: 1, S: 0 } }),
  resultats: (r) => {
    const S = r.resultat.strategies, rg = rangs(S.map((s) => s.score_moyen));
    const coopMoy = (k) => r.resultat.cooperation[k].reduce((a, b) => a + b, 0) / S.length;
    return html`<table class="studio-table"><thead><tr><th>Stratégie</th><th class="n">Gain moyen par tour</th><th class="n">Rang</th><th class="n">Coopération</th></tr></thead>
      <tbody>${S.map((s, k) => html`<tr><td title=${s.regle}>${s.libelle}</td><td class="n">${nf(s.score_moyen, 3)}</td><td class="n">${rg[k]}</td><td class="n">${pc(coopMoy(k))}</td></tr>`)}</tbody></table>
      <p class="studio-petit">Ordre fixe (celui de la liste), rang indiqué à part. Survolez une stratégie pour voir sa règle.</p>
      <h3>Évolution d'une population (part de chaque stratégie)</h3>
      <${Courbes} x="génération" y="part de la population" series=${S.map((s, k) => ({ nom: s.libelle, points: r.resultat.evolution.map((v, g) => [g, v[k]]) }))} />`;
  },
  comparer: (a, b) => {
    const ids = b.r.resultat.strategies.map((s) => s.id);
    const sa = Object.fromEntries(a.r.resultat.strategies.map((s) => [s.id, s.score_moyen]));
    return html`<p class="studio-petit">Situation A : ${a.par.tours} tours, bruit ${pc(a.par.bruit)}, T = ${a.par.T}. Situation B : ${b.par.tours} tours, bruit ${pc(b.par.bruit)}, T = ${b.par.T}.</p>
      <table class="studio-table"><thead><tr><th>Stratégie</th><th class="n">A</th><th class="n">B</th></tr></thead>
      <tbody>${ids.map((id, k) => html`<tr><td>${LIB[id]}</td><td class="n">${sa[id] == null ? "—" : nf(sa[id], 3)}</td><td class="n">${nf(b.r.resultat.strategies[k].score_moyen, 3)}</td></tr>`)}</tbody></table>`;
  },
  mecanismes: html`<ul>
    <li><strong>L'ombre de l'avenir.</strong> Quand on se recroise souvent, trahir aujourd'hui se paie demain : la réciprocité devient payante.</li>
    <li><strong>Donnant-donnant</strong> ne bat jamais son adversaire dans une partie (au mieux, égalité), mais s'en sort bien en moyenne : gagner un tournoi n'est pas gagner chaque duel.</li>
    <li><strong>Le bruit</strong> casse la réciprocité stricte : une erreur déclenche une vendetta entre deux donnant-donnant ; la générosité (pardonner parfois) la répare.</li>
    <li><strong>La population compte.</strong> Parmi des naïfs, les traîtres prospèrent ; parmi des réciproques, ils s'effondrent.</li></ul>`,
  application: html`<p>Dans une équipe ou un partenariat durable : commencer par coopérer, répondre clairement à une défection, pardonner vite les erreurs
    de bonne foi, et rendre l'avenir commun visible (projets longs, rencontres régulières). Inversement, une relation ponctuelle sans lendemain
    laisse peu de raisons de coopérer : c'est là que les règles et les contrats prennent le relais.</p>`,
};

export function monterExperience(el) { return monterDefinition(el, DEF); }
