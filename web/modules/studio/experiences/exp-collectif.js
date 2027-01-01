// Expérience 4 — Optimisation individuelle et performance collective.
import { html, nf, pc } from "../commun.js";
import { monterDefinition, Curseur, Courbes } from "./cadre.js";

const DEF = {
  numero: 4,
  titre: "Quand chacun optimise pour soi",
  probleme: html`<p><strong>Une route.</strong> Chaque matin, 200 personnes choisissent entre une route fixe (toujours la même durée) et une route partagée
    qui ralentit quand elle est fréquentée. Chacune prend la route qui a été la plus rapide la veille. Le groupe arrive-t-il à la répartition qui
    minimise la durée moyenne ?</p>
    <p><strong>Une ressource commune.</strong> Dix usagers prélèvent dans une ressource qui se renouvelle (une réserve, un stock, l'attention d'une équipe).
    Chacun peut prélever ce qui l'arrange, ou s'en tenir à un quota coordonné. Que devient la ressource ?</p>`,
  prediction: {
    question: "Si chacun choisit la route la plus rapide pour lui, la durée moyenne du groupe sera…",
    choix: ["la plus courte possible", "un peu plus longue que le minimum", "nettement plus longue que le minimum"],
    verdict: (p, r) => {
      const x = r.route.resultat.prix_de_l_anarchie;
      const vrai = x < 1.02 ? "la plus courte possible" : x < 1.15 ? "un peu plus longue que le minimum" : "nettement plus longue que le minimum";
      return `Ici, l'équilibre individuel donne une durée moyenne ${nf(x, 2)} fois le minimum (${vrai}). Vous aviez répondu « ${p} ».`;
    },
  },
  parametres: { duree_fixe: 1, duree_base: 0, sensibilite: 1, exposant: 1, reconsideration: 0.2, part_cooperants: 0, effort_individuel: 0.02, escalade: 0.08, graine: 12345 },
  controles: (p, fixer) => html`<h3 style="margin-top:0">Route</h3>
    <${Curseur} lib="Durée de la route fixe" v=${p.duree_fixe} min=${0.5} max=${2} pas=${0.05} fixer=${fixer("duree_fixe")} />
    <${Curseur} lib="Ralentissement de la route partagée quand tout le monde la prend" v=${p.sensibilite} min=${0.2} max=${3} pas=${0.1} fixer=${fixer("sensibilite")} />
    <${Curseur} lib="Forme du ralentissement (1 = linéaire, plus = embouteillage brutal)" v=${p.exposant} min=${1} max=${6} pas=${0.5} fixer=${fixer("exposant")} />
    <${Curseur} lib="Part des personnes qui reconsidèrent chaque jour" v=${p.reconsideration} min=${0.02} max=${1} pas=${0.02} fixer=${fixer("reconsideration")} format=${(x) => pc(x)} />
    <h3>Ressource commune</h3>
    <${Curseur} lib="Part des usagers qui respectent le quota" v=${p.part_cooperants} min=${0} max=${1} pas=${0.1} fixer=${fixer("part_cooperants")} format=${(x) => pc(x)} />
    <${Curseur} lib="Prélèvement initial d'un usager libre (part du stock par an)" v=${p.effort_individuel} min=${0.005} max=${0.06} pas=${0.005} fixer=${fixer("effort_individuel")} format=${(x) => pc(x, 1)} />
    <${Curseur} lib="Surenchère annuelle d'un usager libre (tant que ça rapporte)" v=${p.escalade} min=${0} max=${0.2} pas=${0.01} fixer=${fixer("escalade")} format=${(x) => pc(x)} />
    <label class="studio-petit">Graine <input type="number" style="width:90px" value=${p.graine} onChange=${(e) => fixer("graine")(Number(e.target.value))} /></label>`,
  lancer: async (api, p) => {
    const [route, res] = await Promise.all([
      api.post("/api/decision/experiences/congestion", { duree_fixe: p.duree_fixe, duree_base: p.duree_base, sensibilite: p.sensibilite, exposant: p.exposant,
        reconsideration: p.reconsideration, personnes: 200, jours: 80, graine: p.graine }),
      api.post("/api/decision/experiences/communs", { part_cooperants: p.part_cooperants, effort_individuel: p.effort_individuel, escalade: p.escalade, usagers: 10, annees: 60, graine: p.graine })]);
    return { route, res, hypotheses: [...route.hypotheses, ...res.hypotheses], limites: [...route.limites, ...res.limites], avertissements: route.avertissements, graine: p.graine };
  },
  resultats: (r) => {
    const R = r.route.resultat, C = r.res.resultat;
    return html`<h3 style="margin-top:0">Route : part du groupe sur la route partagée</h3>
      <${Courbes} x="jour" y="part sur la route partagée" series=${[{ nom: "choix individuels", points: R.serie.map((s, k) => [k, s.part_partagee]) }]}
        reperes=${[{ y: R.part_optimale, texte: "optimum collectif" }, { y: R.part_equilibre, texte: "équilibre individuel" }]} />
      <p>Durée moyenne à l'équilibre individuel : ${nf(R.duree_equilibre)} ; au mieux pour le groupe : ${nf(R.duree_optimale)} (rapport ${nf(R.prix_de_l_anarchie, 2)}). Dernier jour simulé : ${nf(R.serie[R.serie.length - 1].duree_moyenne)}.</p>
      <h3>Ressource commune : stock au fil des années</h3>
      <${Courbes} x="année" y="stock" series=${[{ nom: "stock", points: C.serie.map((s, k) => [k, s.stock]) }]}
        reperes=${[{ y: 500, texte: "stock du rendement durable" }]} />
      <p>${C.effondrement ? `La ressource s'effondre${C.annee_effondrement != null ? ` (année ${C.annee_effondrement})` : ""}.` : "La ressource se maintient."}
        ${C.gain_cumule_libre != null ? ` Gain cumulé d'un usager libre : ${nf(C.gain_cumule_libre, 0)}.` : ""}
        ${C.gain_cumule_cooperant != null ? ` Gain cumulé d'un usager qui respecte le quota : ${nf(C.gain_cumule_cooperant, 0)}.` : ""}</p>`;
  },
  comparer: (a, b) => html`<table class="studio-table"><thead><tr><th></th><th class="n">A</th><th class="n">B</th></tr></thead><tbody>
    <tr><td>Rapport équilibre / optimum (route)</td><td class="n">${nf(a.r.route.resultat.prix_de_l_anarchie, 2)}</td><td class="n">${nf(b.r.route.resultat.prix_de_l_anarchie, 2)}</td></tr>
    <tr><td>Part respectant le quota</td><td class="n">${pc(a.par.part_cooperants)}</td><td class="n">${pc(b.par.part_cooperants)}</td></tr>
    <tr><td>Stock final</td><td class="n">${nf(a.r.res.resultat.serie.at(-1).stock, 0)}</td><td class="n">${nf(b.r.res.resultat.serie.at(-1).stock, 0)}</td></tr>
    <tr><td>Gain cumulé d'un usager libre</td><td class="n">${nf(a.r.res.resultat.gain_cumule_libre, 0)}</td><td class="n">${nf(b.r.res.resultat.gain_cumule_libre, 0)}</td></tr></tbody></table>`,
  mecanismes: html`<ul>
    <li><strong>Externalité.</strong> En prenant la route partagée, chacun ralentit aussi les autres, mais ne compte que sa propre durée. La somme des choix
      individuellement raisonnables n'est pas le meilleur choix collectif.</li>
    <li><strong>Équilibre stable, mais inefficace.</strong> À l'équilibre, personne n'a intérêt à changer seul ; c'est pour cela qu'il persiste.</li>
    <li><strong>Ressource commune.</strong> Le gain d'un prélèvement va à l'usager, la perte de stock est partagée par tous : chacun a intérêt à prélever plus,
      jusqu'à l'effondrement. Un quota coordonné maintient le stock ; mais un usager libre parmi des coopérants gagne plus qu'eux à court terme.</li>
    <li><strong>Inertie.</strong> Si tout le monde réagit en même temps, le groupe oscille au lieu de converger.</li></ul>`,
  application: html`<p>Dans une équipe, les ressources communes sont souvent invisibles : l'attention (réunions, sollicitations), un serveur partagé, un budget.
    Optimiser son propre temps en interrompant les autres dégrade le temps de tous. Les remèdes ressemblent à ceux des routes et des ressources : rendre
    le coût visible, fixer des règles communes (plages sans réunion, quotas), et les faire respecter par ceux qui en bénéficient.</p>`,
};

export function monterExperience(el) { return monterDefinition(el, DEF); }
