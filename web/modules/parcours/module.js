// Parcours intégré de la Livraison 1 : « Le temps d'Inès » (propriété : modélisation).
// La question → la carte → la matrice → la prédiction → la simulation → la comparaison
// sous plusieurs conditions → les conséquences → les limites → ce qu'on en retient.
import { render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import {
  html, Page, EnTete, Panneau, Curseur, Selecteur, Onglets, Bouton, Note, BadgeStatut, BlocHypotheses,
  Chiffre, Prediction, RappelCausalite, ChampTexte, LegendeStatuts,
} from "@ui/composants.js";
import { histogramme, bandes, courbes, repartition, formatNombre } from "@ui/graphiques.js";

// Deux chiffres significatifs pour les résultats d'un modèle jouet (130 [85 ; 180], regret 1,3) ; vrai signe moins.
// Un nombre de décimales explicite (fmt(v, 2)) reste respecté.
const fmt = (v, d) => {
  if (v == null || Number.isNaN(v)) return "—";
  let x = Number(v);
  if (d == null && x !== 0) { const p = 10 ** (Math.floor(Math.log10(Math.abs(x))) - 1); x = Math.round(x / p) * p; d = 2; }
  return formatNombre(x, d).replace(/^-/, "\u2212");
};
import { ORDRE, couleurStrategie, carteSimple, grilleRegions, chaleurHeures } from "./vues.js";

const ETAPES = [
  { id: "question", libelle: "1. La question" },
  { id: "carte", libelle: "2. Le système" },
  { id: "matrice", libelle: "3. Les critères" },
  { id: "prediction", libelle: "4. Votre prédiction" },
  { id: "simulation", libelle: "5. Douze mois simulés" },
  { id: "comparaison", libelle: "6. Selon les conditions" },
  { id: "consequences", libelle: "7. Conséquences" },
  { id: "limites", libelle: "8. Limites" },
  { id: "retenir", libelle: "9. Ce qu'on en retient" },
];

// Hypothèses modifiables, groupées par thème. Les plus décisives sont visibles, les autres dans « Hypothèses avancées ».
const PRINCIPALES = [
  { id: "heures_semaine", pas: 1, unite: "h" },
  { id: "p_imprevu", pas: 0.05, pct: true },
  { id: "valeur_partielle", pas: 0.05, pct: true },
  { id: "cout_fragmentation", pas: 0.01, pct: true },
];
const GROUPES = [
  { titre: "Temps", aide: "Ce qui reste des heures prévues.", hyp: [
    { id: "heures_imprevu", pas: 0.5, unite: "h" }, { id: "remise_en_route", pas: 0.5, unite: "h" }, { id: "periode", pas: 1, unite: "sem." }] },
  { titre: "Énergie", aide: "Ce qui use et ce qui repose.", hyp: [
    { id: "fatigue", pas: 0.01 }, { id: "stress", pas: 0.05 }, { id: "lassitude", pas: 0.01 }] },
  { titre: "Projets", aide: "Ce que valent les projets, et quand.", hyp: [
    { id: "penalite_facteur", pas: 0.1 }, { id: "biais_duree", pas: 0.05, unite: "×" }, { id: "marge", pas: 0.05, pct: true }] },
];
// Ce qu'on additionne dans « valeur » : ce choix décide souvent du classement, il est donc au premier plan.
const COMPOSITION = [
  { id: "valeur_projets_facteur", pas: 0.25, unite: "×", libelle: "Poids des projets livrés" },
  { id: "valeur_competences_facteur", pas: 0.25, unite: "×", libelle: "Poids des compétences acquises" },
  { id: "valeur_energie", pas: 0.25, unite: "pt", libelle: "Points par point d'énergie préservée" },
];
const CLES_COMPOSITION = COMPOSITION.map((c) => c.id);

const PRESETS = [
  { id: "imprevus", libelle: "Imprévus × stress", x: "p_imprevu", vx: [0, 0.2, 0.4, 0.6, 0.8], y: "stress", vy: [0, 0.25, 0.5, 1] },
  { id: "valeurs", libelle: "Ce qu'on valorise", x: "valeur_competences_facteur", vx: [0, 1, 2, 3, 5], y: "penalite_facteur", vy: [0, 0.5, 1] },
  { id: "friction", libelle: "Friction × valeur des compétences", x: "valeur_competences_facteur", vx: [0.5, 1, 2, 3, 5], y: "cout_fragmentation", vy: [0, 0.03, 0.06, 0.12] },
  { id: "energie", libelle: "Fatigue × stress", x: "stress", vx: [0, 0.2, 0.5, 1], y: "fatigue", vy: [0.04, 0.08, 0.15, 0.3] },
  { id: "temps", libelle: "Temps disponible × imprévus", x: "heures_semaine", vx: [5, 8, 10, 15, 20], y: "p_imprevu", vy: [0, 0.25, 0.5, 0.75] },
];

const CLE = "dl-parcours-temps";
const memoire = (() => { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch { return {}; } })();
const garder = (m) => { try { localStorage.setItem(CLE, JSON.stringify(m)); } catch {} };

// ───────────────────────── utilitaires
function Graphe({ f, donnees, options, classe = "" }) {
  const ref = useRef(null), inst = useRef(null);
  useEffect(() => {
    if (!ref.current || !donnees) return;
    inst.current = f(ref.current, donnees, options || {});
    return () => { inst.current && inst.current.detruire && inst.current.detruire(); inst.current = null; };
  }, [f, JSON.stringify(donnees), JSON.stringify(options || {})]);
  return html`<div class=${"pt-graphe " + classe} ref=${ref}></div>`;
}

function Vue({ rendu, args, classe = "" }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) { const v = rendu(ref.current, ...args); return () => v && v.detruire && v.detruire(); } },
    [rendu, JSON.stringify(args)]);
  return html`<div class=${classe} ref=${ref}></div>`;
}

const pastille = (id) => html`<span class="pt-pastille" style=${`background:${couleurStrategie(id)}`}></span>`;
const valParam = (h, v) => (h && h.pct ? Math.round(v * 100) : v);

// ───────────────────────── étapes
function EtapeQuestion({ d }) {
  const s = d.situation, p = s.personnage;
  return html`
    <${Panneau} titre=${"La question d'" + p.nom.split(" ")[0]} meta="personnage fictif">
      <p class="pt-question">« ${s.question} »</p>
      <p>${p.portrait}</p>
      <div class="pt-deux">
        <div><h4>Contraintes</h4><ul>${p.contraintes.map((c) => html`<li>${c}</li>`)}</ul></div>
        <div><h4>Objectifs (concurrents)</h4><ul>${p.objectifs.map((c) => html`<li>${c}</li>`)}</ul></div>
      </div>
    </${Panneau}>
    <div class="pt-pile">
      <${Panneau} titre="Compétences à développer" variante="filet">
        <table class="pt-table"><thead><tr><th>Compétence</th><th>Niveau initial</th><th>Demi-vie sans pratique</th><th>Prérequis</th></tr></thead>
        <tbody>${s.competences.map((c) => html`<tr><td>${c.libelle}</td><td>${Math.round(c.niveau_initial * 100)}/100</td>
          <td>${c.demi_vie} sem.</td><td>${Object.keys(c.prerequis || {}).map((k) => s.competences.find((x) => x.id === k)?.libelle).join(", ") || "—"}</td></tr>`)}</tbody></table>
      </${Panneau}>
      <${Panneau} titre="Projets" variante="filet">
        <table class="pt-table"><thead><tr><th>Projet</th><th>Effort estimé</th><th>Échéance</th><th>Compétences utilisées</th></tr></thead>
        <tbody>${s.projets.map((q) => html`<tr><td>${q.libelle}</td><td>${q.effort} h</td><td>${q.echeance ? "semaine " + q.echeance : "aucune"}</td>
          <td>${Object.keys(q.competences).map((k) => s.competences.find((x) => x.id === k)?.libelle).join(", ")}</td></tr>`)}</tbody></table>
        <p class="meta">Effort exprimé « à pleine compétence » : une débutante met plus longtemps.</p>
      </${Panneau}>
    </div>
    <${Panneau} titre="Cinq manières de s'organiser" meta="ordre de présentation fixe, sans classement">
      <ul class="pt-strategies">${ORDRE.map((id) => html`<li>${pastille(id)}<strong>${d.strategies[id].libelle}.</strong> ${d.strategies[id].regle}</li>`)}</ul>
      <${Note} type="info">Aucune n'est meilleure par principe. La question de ce parcours est : <em>dans quelles conditions</em> chacune l'emporte-t-elle ?</${Note}>
    </${Panneau}>`;
}

function EtapeCarte({ d, analyse }) {
  const ref = useRef(null);
  const [mode, setMode] = useState("simple");
  const [boucle, setBoucle] = useState(null);
  useEffect(() => {
    let vue = null, annule = false;
    (async () => {
      try {
        const m = await import("@modules/carte/vue-carte.js");
        if (annule || !ref.current || !m.monterCarte) return;
        vue = m.monterCarte(ref.current, d.carte, { lectureSeule: true });
        setMode("mapper");
      } catch { /* System Mapper pas encore disponible : rendu simple */ }
    })();
    return () => { annule = true; if (typeof vue === "function") vue(); else vue && vue.detruire && vue.detruire(); };
  }, []);
  const boucles = analyse?.resultat?.boucles || [];
  return html`
    <${Panneau} titre=${d.carte.titre} meta=${`${d.carte.noeuds.length} éléments, ${d.carte.liens.length} relations supposées`}>
      <${RappelCausalite} />
      <div ref=${ref} class="pt-carte-hote">${mode === "simple" && html`<${Vue} rendu=${carteSimple} args=${[d.carte, { boucle }]} />`}</div>
      <div class="pt-legende-carte"><${LegendeStatuts} />
        <span class="meta">+ : même sens · − : sens opposé · pointillés : relation incertaine · trait pâle : absente de la simulation</span></div>
    </${Panneau}>
    ${boucles.length > 0 && html`<${Panneau} titre="Boucles de rétroaction repérées" variante="filet" meta="analyse automatique du graphe">
      <ul class="pt-boucles">${boucles.map((b, i) => html`<li>
        <button class="dl-bouton dl-bouton--discret dl-bouton--petit" onClick=${() => setBoucle(boucle === b ? null : b)}>${boucle === b ? "masquer" : "montrer"}</button>
        <strong>${b.type === "R" ? "Amplificatrice (R)" : b.type === "B" ? "Stabilisatrice (B)" : "Nature inconnue"}</strong> :${"\u00a0"}
        ${b.libelles.join(" → ")} → ${b.libelles[0]}${b.delai_total ? ` · délai cumulé ${b.delai_total} sem.` : ""}</li>`)}</ul>
      <p class="meta">${(analyse.resultat.limites_par_mecanisme?.boucles || []).slice(0, 2).join(" ")}</p>
    </${Panneau}>`}
    <${Note} type="attention" titre="Ce que la carte apporte.">Elle montre des effets indirects : livrer un projet réduit la dispersion, ce qui libère du temps productif (boucle amplificatrice) ;
      travailler fatigue, ce qui réduit l'efficacité (boucle stabilisatrice). La simulation chiffre ces boucles — sous les hypothèses de la carte.</${Note}>`;
}

function decisionSansChiffres(d) {
  const base = d.decision || {
    question: d.situation.question, fictif: true,
    options: ORDRE.map((id) => ({ id, libelle: d.strategies[id].libelle, description: d.strategies[id].regle, reversible: true })),
    // « valeur » additionne déjà projets et compétences : on ne la met pas à côté de ses composantes.
    criteres: Object.entries(d.criteres_indicateurs).filter(([id, c]) => c.indicateur !== "valeur").map(([id, c]) => ({
      id, libelle: d.indicateurs[c.indicateur]?.libelle + (c.statistique === "p10" ? " (10 % des pires futurs)" : ""),
      sens: d.indicateurs[c.indicateur]?.sens || "max", poids: 0.2, nature: "quantitatif", unite: d.indicateurs[c.indicateur]?.unite })),
    evaluations: {},
  };
  return base;
}

function EtapeMatrice({ d, decision, evaluations, surDecision }) {
  const ref = useRef(null);
  const [mode, setMode] = useState("simple");
  const doc = { ...decision, evaluations: evaluations || {} };
  useEffect(() => {
    let vue = null, annule = false;
    (async () => {
      try {
        const m = await import("@modules/studio/matrice.js");
        if (annule || !ref.current || !m.monterMatrice) return;
        ref.current.innerHTML = "";
        vue = m.monterMatrice(ref.current, doc, { lectureSeule: false, surChangement: surDecision });
        setMode("studio");
      } catch { /* Decision Studio pas encore disponible : tableau simple */ }
    })();
    return () => { annule = true; if (typeof vue === "function") vue(); else vue && vue.detruire && vue.detruire(); };
  }, [JSON.stringify(evaluations || {})]);
  return html`
    <${Panneau} titre="Matrice de décision" meta=${evaluations ? "évaluations calculées par la simulation" : "évaluations masquées jusqu'à la simulation"}>
      <p>Avant de chiffrer quoi que ce soit : qu'est-ce qui compte pour Inès ? Ajustez les poids. Les critères correspondent aux indicateurs que la simulation mesure.</p>
      <div ref=${ref}>${mode === "simple" && html`<table class="pt-table">
        <thead><tr><th>Critère</th><th>Sens</th><th>Poids</th>${decision.options.map((o) => html`<th>${pastille(o.id)}${o.libelle}</th>`)}</tr></thead>
        <tbody>${decision.criteres.map((c) => html`<tr><td>${c.libelle}</td><td>${c.sens === "min" ? "à minimiser" : "à maximiser"}</td>
          <td><input class="dl-saisie pt-poids" type="number" min="0" max="1" step="0.05" value=${c.poids}
            onInput=${(e) => surDecision({ ...decision, criteres: decision.criteres.map((x) => x.id === c.id ? { ...x, poids: Number(e.currentTarget.value) } : x) })} /></td>
          ${decision.options.map((o) => { const v = evaluations?.[o.id]?.[c.id]; return html`<td class="mono">${v ? html`${fmt(v.valeur)}<span class="meta"> [${fmt(v.min)} ; ${fmt(v.max)}]</span>` : c.nature === "qualitatif" ? "qualitatif" : "?"}</td>`; })}</tr>`)}</tbody></table>`}</div>
      <p class="meta">Un poids est une préférence, pas un fait. Une contrainte, elle, est éliminatoire.</p>
      ${decision.criteres.some((c) => d.criteres_indicateurs[c.id]?.indicateur === "valeur") && decision.criteres.some((c) => ["projets_livres", "competences"].includes(c.id))
        ? html`<${Note} type="attention" titre="Double comptage.">« Valeur créée » additionne déjà les projets et les compétences : la garder à côté de ces critères leur donne deux fois du poids.</${Note}>`
        : html`<p class="meta">La « valeur créée » de la simulation n'est pas un critère ici : elle additionne projets et compétences, déjà présents, et les compter deux fois fausserait les poids.</p>`}
    </${Panneau}>`;
}

function EtapePrediction({ d, prediction, surPrediction }) {
  const [choix, setChoix] = useState(prediction?.meilleure || "");
  const [robuste, setRobuste] = useState(prediction?.robuste || "");
  const [raison, setRaison] = useState(prediction?.raison || "");
  const engage = !!prediction;
  return html`
    <${Panneau} titre="Votre prédiction, avant toute simulation" variante="retrait">
      <p>Prédire d'abord rend la surprise instructive : on voit ce que notre intuition avait mal estimé.</p>
      <div class="pt-deux">
        <${Selecteur} libelle="Quelle stratégie créera le plus de valeur pour Inès, en moyenne ?" valeur=${choix}
          options=${[{ valeur: "", libelle: "— choisir —" }, ...ORDRE.map((id) => ({ valeur: id, libelle: d.strategies[id].libelle }))]} surChangement=${setChoix} />
        <${Selecteur} libelle="Laquelle résistera le mieux aux mauvaises années (10 % des pires futurs) ?" valeur=${robuste}
          options=${[{ valeur: "", libelle: "— choisir —" }, ...ORDRE.map((id) => ({ valeur: id, libelle: d.strategies[id].libelle }))]} surChangement=${setRobuste} />
      </div>
      <${ChampTexte} libelle="Pourquoi ? (facultatif)" multiligne lignes=${2} valeur=${raison} surChangement=${setRaison} />
      ${engage ? html`<p class="meta">Prédiction notée le ${new Date(prediction.date).toLocaleString("fr-FR")}. Vous pouvez la changer, mais la première est conservée.</p>` : null}
      <${Bouton} desactive=${!choix || !robuste} surClic=${() => surPrediction({ meilleure: choix, robuste, raison, date: new Date().toISOString(), premiere: prediction?.premiere || { meilleure: choix, robuste } })}>
        Je note ma prédiction</${Bouton}>
    </${Panneau}>
    <${Prediction} question="Combien de projets (sur 3) Inès livrera-t-elle en moyenne avec la répartition uniforme ?" min=${0} max=${3} pas=${0.1}
      valeurInitiale=${prediction?.uniforme ?? 1.5} surPrediction=${(v) => surPrediction({ ...(prediction || {}), uniforme: v })}>
      <span class="meta">Réponse à l'étape 5.</span></${Prediction}>`;
}

function CurseurHyp({ d, h, val, regler }) {
  const P = d.parametres[h.id];
  const max = h.id === "heures_semaine" ? Math.min(P.max, 30) : P.max;
  return html`<${Curseur} libelle=${h.libelle || P.libelle} valeur=${valParam(h, val(h.id))} min=${valParam(h, P.min)} max=${valParam(h, max)}
    pas=${h.pct ? Math.round(h.pas * 100) : h.pas} unite=${h.pct ? "%" : h.unite || ""} format=${(v) => fmt(v)}
    surChangement=${(v) => regler(h.id, h.pct ? v / 100 : v)} />`;
}

function Hypotheses({ d, surcharges, setSurcharges, situationId, setSituationId, tirages, setTirages, graine, setGraine, lancer, enCours }) {
  const P = d.parametres;
  const val = (id) => surcharges[id] ?? d.situation.parametres?.[id] ?? P[id].defaut;
  const regler = (id, v) => setSurcharges({ ...surcharges, [id]: v });
  const composition = (sur) => Object.fromEntries(Object.entries(sur).filter(([k]) => CLES_COMPOSITION.includes(k)));
  const choisir = (id) => { setSituationId(id); setSurcharges({ ...d.situations[id].surcharges, ...composition(surcharges) }); };
  return html`
    <${Panneau} titre="Dans quelle année Inès se trouve-t-elle ?" meta="cinq situations au même rang : aucune n'est « la » réalité">
      <div class="pt-situations" role="group" aria-label="Situations d'Inès">${Object.entries(d.situations).map(([id, x]) => html`
        <button type="button" class="pt-situation" aria-pressed=${id === situationId} onClick=${() => choisir(id)}>
          <strong>${x.libelle}</strong><span>${x.description}</span></button>`)}</div>
      <p class="meta">Choisir une situation remplace les hypothèses ci-dessous ; vos réglages de la valeur sont conservés.</p>
    </${Panneau}>
    <${Panneau} titre="Ce que l'on compte comme « valeur »" variante="retrait" meta="ce choix décide souvent du classement">
      <p>La valeur créée additionne trois choses, avec les poids que vous choisissez : les projets livrés (ou avancés), les compétences gagnées sur l'année,
        et, si vous le voulez, l'énergie préservée. Ce sont des préférences, pas des faits.</p>
      <div class="pt-composition">${COMPOSITION.map((h) => html`<${CurseurHyp} d=${d} h=${h} val=${val} regler=${regler} />`)}</div>
    </${Panneau}>
    <${Panneau} titre="Hypothèses modifiables" variante="filet" meta="chaque curseur est une hypothèse, pas une donnée">
      <div class="pt-principaux">${PRINCIPALES.map((h) => html`<${CurseurHyp} d=${d} h=${h} val=${val} regler=${regler} />`)}</div>
      <details class="pt-avancees"><summary>Hypothèses avancées</summary>
        <div class="pt-groupes">${GROUPES.map((g) => html`<div><h4>${g.titre}</h4><p class="meta">${g.aide}</p>
          ${g.hyp.map((h) => html`<${CurseurHyp} d=${d} h=${h} val=${val} regler=${regler} />`)}</div>`)}
          <div><h4>Apprentissage</h4><p class="meta">La forme de la courbe change ce que rapporte une heure.</p>
            <${Selecteur} libelle=${P.courbe.libelle} valeur=${val("courbe")} options=${[{ valeur: "s", libelle: "courbe en S (démarrage lent)" }, { valeur: "decroissant", libelle: "rendements décroissants" }]}
              surChangement=${(v) => regler("courbe", v)} /></div>
        </div>
      </details>
      <div class="pt-lancer">
        <${Curseur} libelle="Futurs tirés" valeur=${tirages} min=${200} max=${10000} pas=${200} surChangement=${setTirages} />
        <${ChampTexte} libelle="Graine" type="number" valeur=${graine} surChangement=${(v) => setGraine(Math.max(0, Math.floor(v || 0)))} />
        <${Bouton} surClic=${lancer} desactive=${enCours}>${enCours ? "Calcul…" : "Simuler douze mois"}</${Bouton}>
        <${Bouton} variante="discret" surClic=${() => choisir("reference")}>Revenir aux hypothèses de départ</${Bouton}>
      </div>
    </${Panneau}>`;
}

function Conditions({ d, cond, enCours }) {
  if (!cond) return enCours ? html`<p class="meta pt-calcul" role="status"><span class="pt-sablier" aria-hidden="true"></span> Calcul du classement dans les cinq situations…</p>` : null;
  const lib = (s) => d.strategies[s].libelle;
  return html`<${Panneau} titre="Le classement selon les conditions" meta=${`${cond.tirages} futurs par situation, graine ${cond.graine}, avec vos réglages de la valeur`}>
    <p>Avant tout classement : la stratégie qui obtient la meilleure moyenne change avec la situation. Voici ce que donne le modèle dans chacune.</p>
    <table class="pt-table"><thead><tr><th>Situation</th><th>Meilleure moyenne dans ces conditions</th><th>Écart avec la suivante</th></tr></thead>
      <tbody>${Object.values(cond.resultat).map((c) => html`<tr><td>${c.libelle}</td>
        <td>${c.distinct ? html`${pastille(c.en_tete)}${lib(c.en_tete)}` : html`<span class="pt-indistinct">indistinct : ${pastille(c.en_tete)}${lib(c.en_tete)} ≈ ${pastille(c.second)}${lib(c.second)}</span>`}</td>
        <td class="mono">${fmt(Math.round(c.ecart * 10) / 10)} ± ${fmt(Math.round(20 * c.erreur) / 10)} points${c.distinct ? "" : html` <span class="meta">(dans le bruit des tirages)</span>`}</td></tr>`)}</tbody></table>
    <p class="meta">« Indistinct » : l'écart est inférieur à deux erreurs de Monte-Carlo ; le modèle ne permet pas de départager. L'étape 6 montre les régions de bascule en détail.</p>
  </${Panneau}>`;
}

function Revelation({ d, res, prediction }) {
  if (!prediction) return html`<${Note} type="attention">Vous n'avez pas noté de prédiction (étape 4) : la comparaison avec votre intuition n'est pas possible.</${Note}>`;
  const S = res.resultat.strategies;
  const meilleure = ORDRE.filter((s) => S[s]).reduce((a, b) => (S[b].indicateurs.valeur.moyenne > S[a].indicateurs.valeur.moyenne ? b : a));
  const robuste = ORDRE.filter((s) => S[s]).reduce((a, b) => (S[b].indicateurs.valeur.p10 > S[a].indicateurs.valeur.p10 ? b : a));
  const indistinct = res.resultat.ecarts.find((e) => !e.distinct && (e.a === meilleure || e.b === meilleure));
  const lib = (s) => d.strategies[s].libelle.toLowerCase();
  return html`<${Panneau} titre="Votre prédiction face à la simulation" variante="retrait">
    <ul>
      <li>Vous pensiez : <strong>${lib(prediction.meilleure)}</strong>. Avec ces hypothèses, la meilleure moyenne est celle de <strong>${lib(meilleure)}</strong>
        ${indistinct ? html` — mais l'écart avec ${lib(indistinct.a === meilleure ? indistinct.b : indistinct.a)} n'est pas distinguable du hasard des tirages` : ""}.</li>
      <li>Pour les mauvaises années, vous pensiez : <strong>${lib(prediction.robuste)}</strong> ; la simulation donne <strong>${lib(robuste)}</strong>.</li>
      ${prediction.uniforme != null && html`<li>Projets livrés en répartition uniforme : vous aviez estimé ${fmt(prediction.uniforme)}, la simulation donne ${fmt(S.uniforme?.indicateurs.projets_livres.moyenne)}.</li>`}
    </ul>
    <p class="meta">Ce n'est pas « la bonne réponse » : c'est la conséquence de ces hypothèses-là. L'étape 6 montre quand elle change.</p>
  </${Panneau}>`;
}

function Dependance({ d, dep, enCours }) {
  if (enCours) return html`<p class="meta pt-calcul" role="status"><span class="pt-sablier" aria-hidden="true"></span> Recherche de l'hypothèse dont dépend le classement (22 variantes)…</p>`;
  if (!dep) return null;
  const R = dep.resultat, h = R.hypotheses[0], lib = (s) => d.strategies[s].libelle.toLowerCase();
  if (!h) return null;
  const v = h.variantes.find((x) => x.marge_tete_origine === h.marge_min) || h.variantes[0];
  return html`<p class="pt-dependance"><strong>Ce classement dépend surtout de « ${h.libelle.toLowerCase()} ».</strong>
    ${h.tete_change
      ? html` Si cette hypothèse valait ${fmt(v.valeur)} au lieu de ${fmt(h.valeur)} (± ${Math.round(100 * R.facteur)} %), la meilleure moyenne passerait de ${lib(R.tete)} à ${lib(v.tete)}.`
      : html` Même en faisant varier cette hypothèse de ± ${Math.round(100 * R.facteur)} %, ${lib(R.tete)} reste en tête, mais son avance tombe de ${fmt(R.ecart)} à ${fmt(h.marge_min)} points.`}
    ${R.hypotheses.filter((x) => x.tete_change).length > 1 ? html` <span class="meta">Autres hypothèses qui changent la tête : ${R.hypotheses.filter((x) => x.tete_change).slice(1, 4).map((x) => x.libelle.toLowerCase()).join(" ; ")}.</span>` : ""}
    <span class="meta"> ${dep.tirages} futurs par variante, une hypothèse à la fois.</span></p>`;
}

function ExplicationUniforme({ d, res }) {
  const S = res.resultat.strategies, u = S.uniforme;
  if (!u || u.indicateurs.projets_livres.moyenne >= 1) return null;
  const n = res.resultat.activites.length, P = res.resultat.parametres;
  const frag = Math.min(0.5, P.cout_fragmentation * (n - 1));
  return html`<p class="meta"><strong>Pourquoi la répartition uniforme livre si peu ?</strong> Elle partage ${fmt(P.heures_semaine)} h entre ${n} activités,
    soit environ ${fmt(P.heures_semaine / n, 1)} h chacune, dont ${Math.round(frag * 100)} % se perdent en dispersion ; aucun projet n'est fini à temps,
    et un projet inachevé ne vaut que ${Math.round(100 * P.valeur_partielle)} % de sa valeur au prorata de son avancement.
    Hypothèse de modélisation : elle partage aussi avec les projets dont l'échéance est déjà hors d'atteinte, comme le ferait quelqu'un qui « avance sur tout ».
    Les curseurs « Valeur d'un projet inachevé » et « Perte par activité en parallèle » changent ce résultat.</p>`;
}

function EtapeSimulation(props) {
  const { d, res, prediction, erreur, cond, condEnCours } = props;
  const [vue, setVue] = useState("valeur");
  const S = res?.resultat?.strategies;
  const ids = S ? ORDRE.filter((s) => S[s]) : [];
  const bornes = S ? S[ids[0]].indicateurs.valeur.histogramme.bornes : null;
  // Part maximale commune aux cinq histogrammes : même échelle verticale, comparaison visuelle juste.
  const partMax = S ? Math.max(...ids.map((s) => { const e = S[s].indicateurs.valeur.histogramme.effectifs, n = e.reduce((a, b) => a + b, 0) || 1; return Math.max(...e) / n; })) : null;
  return html`
    <${Hypotheses} ...${props} />
    ${erreur && html`<${Note} type="attention" titre="Erreur">${erreur}</${Note}>`}
    ${props.enCours && html`<p class="pt-calcul" role="status"><span class="pt-sablier" aria-hidden="true"></span> Calcul en cours : ${fmt(props.tirages)} futurs pour chacune des cinq stratégies (quelques secondes)…</p>`}
    ${!res && !props.enCours && html`<p class="meta">Lancez la simulation pour voir les résultats.</p>`}
    ${res && html`
      <${Conditions} d=${d} cond=${cond} enCours=${condEnCours} />
      <${Revelation} d=${d} res=${res} prediction=${prediction} />
      <${Panneau} titre="Résultats dans la situation choisie" meta=${`${res.tirages.toLocaleString("fr-FR")} futurs, les mêmes pour chaque stratégie`}>
        <table class="pt-table pt-resultats"><thead><tr><th>Stratégie</th><th>Valeur créée (médiane, 10 %–90 %)</th><th>Projets livrés</th>
          <th>Compétences /100</th><th>Énergie /100</th><th>Semaines d'épuisement</th><th>Regret moyen</th><th>En tête dans (part des futurs, sous ces hypothèses)</th></tr></thead>
        <tbody>${ids.map((s) => { const i = S[s].indicateurs; return html`<tr>
          <td>${pastille(s)}${S[s].libelle}</td>
          <td class="mono">${fmt(i.valeur.p50)} <span class="meta">[${fmt(i.valeur.p10)} ; ${fmt(i.valeur.p90)}]</span></td>
          <td class="mono">${fmt(i.projets_livres.moyenne)}</td><td class="mono">${fmt(i.competences.p50)}</td>
          <td class="mono">${fmt(i.energie.p50)}</td><td class="mono">${fmt(i.epuisement.moyenne)}</td>
          <td class="mono">${fmt(i.regret.moyenne)}</td><td class="mono">${Math.round(100 * S[s].p_meilleure)} % ± ${Math.max(1, Math.round(200 * (S[s].p_meilleure_erreur || 0)))}</td></tr>`; })}</tbody></table>
        <p class="meta">Regret : dans chaque futur tiré, écart entre la valeur obtenue et celle de la meilleure stratégie dans ce même futur.
          « En tête dans » : part des futurs où la stratégie fait la meilleure valeur (± deux erreurs de Monte-Carlo). Ce chiffre dépend de ce que l'on compte comme valeur, et de la situation choisie.</p>
        <p class="meta"><strong>Valeur créée (points)</strong> : somme, sur l'année, de la valeur des projets livrés (ou de leur part inachevée), des niveaux de compétence gagnés
          et, si vous l'avez choisi, de l'énergie préservée, avec les poids réglés plus haut. Les points servent à comparer les stratégies entre elles ; ils ne se convertissent ni en euros ni en heures.</p>
        <${Dependance} d=${d} dep=${props.dep} enCours=${props.depEnCours} />
        <${ExplicationUniforme} d=${d} res=${res} />
        ${S[ids[0]].composition_valeur && html`<h4>De quoi est faite la valeur</h4>
        <table class="pt-table"><thead><tr><th>Stratégie</th><th>Projets</th><th>Compétences</th><th>Énergie</th><th>Total (moyenne)</th></tr></thead>
          <tbody>${ids.map((s) => { const c = S[s].composition_valeur || {}; return html`<tr><td>${pastille(s)}${S[s].libelle}</td>
            <td class="mono">${fmt(c.projets)}</td><td class="mono">${fmt(c.competences)}</td><td class="mono">${fmt(c.energie)}</td>
            <td class="mono">${fmt(S[s].indicateurs.valeur.moyenne)}</td></tr>`; })}</tbody></table>`}
      </${Panneau}>
      <${Onglets} actif=${vue} surChangement=${setVue} onglets=${[{ id: "valeur", libelle: "Distributions de la valeur" }, { id: "temps", libelle: "Au fil des semaines" }, { id: "agenda", libelle: "Agenda type" }]} />
      ${vue === "valeur" && html`<p class="meta">Mêmes axes pour les cinq stratégies (valeur créée en points, part des futurs), pour que la comparaison visuelle soit juste.</p>
        <div class="pt-multiples">${ids.map((s) => html`<div><h4>${pastille(s)}${S[s].libelle}</h4>
          <${Graphe} f=${histogramme} donnees=${{ classes: S[s].indicateurs.valeur.histogramme.effectifs.map((n, k) => ({ x0: bornes[k], x1: bornes[k + 1], n })) }}
            options=${{ hauteur: 150, unite: "points", axeX: "valeur créée (points)", quantiles: false, partMax, domaineX: [bornes[0], bornes[bornes.length - 1]],
              reperes: [{ x: S[s].indicateurs.valeur.p50, libelle: "médiane" }], titre: "Valeur, " + S[s].libelle }} /></div>`)}</div>
        <table class="pt-table"><thead><tr><th>Stratégie</th><th>Futur moyen (sans aléa)</th><th>Moyenne des futurs</th></tr></thead>
          <tbody>${ids.map((s) => html`<tr><td>${pastille(s)}${S[s].libelle}</td><td class="mono">${fmt(S[s].reference.valeur)}</td><td class="mono">${fmt(S[s].indicateurs.valeur.moyenne)}</td></tr>`)}</tbody></table>
        <${Note} type="info" titre="Le futur moyen n'est pas la moyenne des futurs.">Avec des imprévus étalés à leur moyenne, la réserve de temps n'est presque jamais débordée ; dans les futurs tirés, les imprévus arrivent par paquets. D'où l'écart entre les deux chiffres, surtout pour les marges.</${Note}>`}
      ${vue === "temps" && html`<div class="pt-multiples">${ids.map((s) => html`<div>
        <h4>${pastille(s)}${S[s].libelle}</h4>
        <${Graphe} f=${bandes} donnees=${{ points: S[s].series.valeur.p50.map((v, t) => ({ x: t + 1, p10: S[s].series.valeur.p10[t], p50: v, p90: S[s].series.valeur.p90[t] })) }}
          options=${{ hauteur: 150, axeX: "semaine", axeY: "valeur cumulée", titre: "Valeur cumulée, " + S[s].libelle }} /></div>`)}</div>
        <${Graphe} f=${courbes} donnees=${{ series: ids.map((s) => ({ nom: S[s].libelle, points: S[s].series.energie.p50.map((v, t) => ({ x: t + 1, y: 100 * v })) })) }}
          options=${{ hauteur: 220, axeX: "semaine", axeY: "énergie médiane /100", titre: "Énergie médiane" }} />`}
      ${vue === "agenda" && html`<p>Dans le futur moyen (sans aléa), comment chaque stratégie répartit-elle les heures d'Inès ? ▪ projet · ◦ compétence.</p>
        ${ids.map((s) => html`<div class="pt-agenda"><h4>${pastille(s)}${S[s].libelle}
          <span class="meta"> — livraisons : ${Object.entries(S[s].reference.livraisons).map(([k, v]) => `${d.situation.projets.find((q) => q.id === k)?.libelle} ${v > 0 ? "sem. " + v : "non livré"}`).join(" · ")}</span></h4>
          <${Vue} rendu=${chaleurHeures} args=${[S[s].reference.heures, res.resultat.activites]} /></div>`)}`}
      <${BlocHypotheses} reponse=${res} />`}`;
}

function EtapeComparaison({ d, surcharges, graine }) {
  const [preset, setPreset] = useState(memoire.preset || "valeurs");
  const [bal, setBal] = useState(memoire.balayages?.[preset] || null);
  const [cas, setCas] = useState(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState(null);
  const P = PRESETS.find((p) => p.id === preset);
  const lib = Object.fromEntries(ORDRE.map((s) => [s, d.strategies[s].libelle]));
  const lancer = async () => {
    setEnCours(true); setErreur(null);
    try {
      const r = await d.api.post("/api/parcours/temps/balayage", { param_x: P.x, valeurs_x: P.vx, param_y: P.y, valeurs_y: P.vy, surcharges, graine, tirages: 300 });
      setBal(r); memoire.balayages = { ...(memoire.balayages || {}), [preset]: r }; memoire.preset = preset; garder(memoire);
    } catch (e) { setErreur(String(e.message || e)); } finally { setEnCours(false); }
  };
  useEffect(() => { setBal(memoire.balayages?.[preset] || null); }, [preset]);
  useEffect(() => { d.api.get("/api/parcours/temps/cas-limites").then(setCas).catch(() => {}); }, []);
  return html`
    <${Panneau} titre="Quand le classement change" meta="chaque case : une variante des hypothèses, les mêmes futurs tirés">
      <p>Une stratégie n'est pas bonne ou mauvaise en soi : elle l'est <em>dans certaines conditions</em>. Choisissez deux hypothèses à faire varier ; les autres restent celles de l'étape 5.</p>
      <div class="pt-presets">${PRESETS.map((p) => html`<${Bouton} petit variante=${p.id === preset ? "principal" : "secondaire"} surClic=${() => setPreset(p.id)}>${p.libelle}</${Bouton}>`)}</div>
      <${Bouton} surClic=${lancer} desactive=${enCours}>${enCours ? "Calcul de la carte…" : "Calculer la carte des régions"}</${Bouton}>
      ${erreur && html`<${Note} type="attention">${erreur}</${Note}>`}
      ${bal && html`<div class="pt-regions">
        <${Vue} rendu=${grilleRegions} args=${[bal.resultat, lib]} classe="pt-grille-hote" />
        <div><ul class="pt-legende-regions">${ORDRE.map((s) => html`<li>${pastille(s)}${lib[s]}</li>`)}</ul>
          <p class="meta">Case hachurée et pâle : la stratégie en tête ne se distingue pas de la seconde au-delà de deux erreurs de Monte-Carlo. Survolez une case pour le détail.</p>
          <p class="meta">${bal.tirages} futurs par case, graine ${bal.graine}.</p></div></div>`}
    </${Panneau}>
    ${cas && html`<${Panneau} titre="Cinq situations construites, chacune avec une stratégie en tête" variante="filet" meta="vérification de la cohérence du modèle">
      <p>Pour vérifier que le modèle ne favorise aucune stratégie par construction, on a fabriqué pour chacune une situation où elle <em>devrait</em> obtenir la meilleure moyenne.</p>
      <table class="pt-table"><thead><tr><th>Situation construite</th><th>Pourquoi</th><th>Attendue</th><th>Obtenue</th></tr></thead>
      <tbody>${ORDRE.map((s) => { const c = cas.resultat[s]; return c && html`<tr><td>${c.titre}</td><td>${c.explication}</td><td>${pastille(s)}${lib[s]}</td>
        <td>${c.conforme ? "✓ " : "✗ "}${lib[c.obtenue]}</td></tr>`; })}</tbody></table>
      <p class="meta">Ces cas testent la cohérence interne du modèle, pas son réalisme.</p>
    </${Panneau}>`}`;
}

function EtapeConsequences({ d, res }) {
  const [choix, setChoix] = useState("concentration");
  if (!res) return html`<${Note} type="attention">Lancez d'abord la simulation (étape 5).</${Note}>`;
  const S = res.resultat.strategies, ids = ORDRE.filter((s) => S[s]);
  const POSTES = [["productives", "Heures productives"], ["fatigue", "Perdues à la fatigue"], ["fragmentation", "Perdues à la dispersion"],
    ["changements", "Remises en route et replanification"], ["imprevus", "Prises par les imprévus"], ["repos", "Repos (réserve ou rien à faire)"]];
  const bilan = (b) => ({ ...b, changements: b.remise + b.replanification });
  return html`
    <${Panneau} titre="Où passent les heures ?" meta="moyenne sur les futurs tirés, en heures par an">
      <p>Effet direct : les heures données à une activité la font avancer. Effets indirects : la dispersion et la fatigue mangent une part de ces heures, l'oubli défait une part de ce qui a été appris.</p>
      ${ids.map((s) => html`<div class="pt-bilan"><h4>${pastille(s)}${S[s].libelle}</h4>
        <${Graphe} f=${repartition} donnees=${{ parts: POSTES.map(([k, l]) => ({ nom: l, valeur: bilan(S[s].bilan_heures)[k] })) }} options=${{ unite: "h", hauteur: 26, titre: "Bilan des heures, " + S[s].libelle }} /></div>`)}
    </${Panneau}>
    <${Panneau} titre="Ce qui fait varier le résultat" variante="filet" meta="corrélation de rang (Spearman) entre un aléa tiré et la valeur créée">
      <${Selecteur} libelle="Stratégie" valeur=${choix} options=${ids.map((s) => ({ valeur: s, libelle: S[s].libelle }))} surChangement=${setChoix} />
      <table class="pt-table pt-facteurs"><thead><tr><th>Aléa</th><th>ρ</th><th>Lecture</th></tr></thead>
      <tbody>${S[choix].facteurs.slice(0, 8).map((f) => html`<tr><td>${f.libelle}</td><td class="mono">${fmt(f.rho_spearman, 2)}</td>
        <td><span class="pt-rho"><span style=${`left:${f.rho_spearman < 0 ? 50 + 50 * f.rho_spearman : 50}%;width:${50 * Math.abs(f.rho_spearman)}%`}></span></span>
        <span class="meta">${Math.abs(f.rho_spearman) < 0.1 ? "lien négligeable" : f.rho_spearman > 0 ? "plus il est élevé, plus la valeur l'est" : "plus il est élevé, moins la valeur l'est"}</span></td></tr>`)}</tbody></table>
      <p class="meta">Une corrélation de rang ne mesure que les aléas prévus par le modèle ; une hypothèse fausse (vitesse d'apprentissage, valeur des projets) n'apparaît pas ici.</p>
    </${Panneau}>
    <${Panneau} titre="Compétences à la fin de l'année" variante="filet" meta="médiane /100">
      <table class="pt-table"><thead><tr><th>Stratégie</th>${d.situation.competences.map((c) => html`<th>${c.libelle}</th>`)}<th>Livraison par projet (part des futurs)</th></tr></thead>
      <tbody>${ids.map((s) => html`<tr><td>${pastille(s)}${S[s].libelle}</td>${d.situation.competences.map((c) => html`<td class="mono">${fmt(S[s].niveaux_finaux[c.id].p50)}</td>`)}
        <td>${d.situation.projets.map((q) => `${q.libelle} ${Math.round(100 * S[s].livraison_par_projet[q.id])} %`).join(" · ")}</td></tr>`)}</tbody></table>
    </${Panneau}>`;
}

function EtapeLimites({ d, res }) {
  return html`
    <${Panneau} titre="Sur quoi repose ce résultat" meta="une conclusion n'est jamais plus solide que son hypothèse la plus fragile">
      <ul class="pt-hyp-liste">${d.situation.hypotheses.map((h) => html`<li><${BadgeStatut} statut=${h.statut} compact /> ${h.texte}</li>`)}</ul>
      <${Note} type="attention" titre="Dix mille futurs ne rendent pas une hypothèse plus vraie.">
        Les futurs tirés mesurent l'incertitude <em>à l'intérieur</em> du modèle (imprévus, durée des projets, énergie). Ils ne disent rien de l'incertitude <em>sur</em> le modèle :
        si la perte due à la dispersion n'est pas de 5 % mais de 15 %, toute la distribution se déplace. C'est pourquoi l'étape 6 fait varier les hypothèses elles-mêmes.</${Note}>
    </${Panneau}>
    <${Panneau} titre="Limites du modèle" variante="filet">
      <ul>${d.limites.map((l) => html`<li>${l}</li>`)}</ul>
      <h4>Ce que le modèle ignore délibérément</h4>
      <ul><li>Le plaisir, la curiosité, le sens : une stratégie « sous-optimale » qui motive peut l'emporter dans la vie réelle.</li>
        <li>L'adaptation : Inès changerait de stratégie en cours d'année ; les règles simulées, non.</li>
        <li>La pression des échéances sur le stress (dessinée sur la carte, absente de la simulation).</li></ul>
    </${Panneau}>
    ${res && html`<${BlocHypotheses} reponse=${res} />`}`;
}

function EtapeRetenir({ d, res, prediction, note, setNote }) {
  const S = res?.resultat?.strategies;
  return html`
    <${Panneau} titre="Ce qu'on en retient" variante="retrait">
      <ol class="pt-lecons">
        <li><strong>La concentration</strong> a la meilleure moyenne quand la valeur n'arrive qu'à la livraison, que changer d'activité coûte cher et que les échéances sont séquentielles ; elle perd quand les compétences négligées s'érodent et comptent beaucoup.</li>
        <li><strong>La répartition uniforme</strong> a la meilleure moyenne quand il faut entretenir beaucoup de choses qui s'oublient et que la dispersion ne coûte presque rien ; avec des échéances et des projets « tout ou rien », elle livre tard ou pas du tout.</li>
        <li><strong>La priorisation dynamique</strong> a la meilleure moyenne quand les valeurs et les échéances sont très inégales ; elle paie le coût de la replanification, et son indice peut se tromper.</li>
        <li><strong>L'alternance</strong> a la meilleure moyenne quand plusieurs compétences à rendements décroissants s'oublient lentement et que la dispersion dans la semaine coûte cher ; elle rate les échéances rapprochées.</li>
        <li><strong>Les marges</strong> ont la meilleure moyenne quand les imprévus sont fréquents et qu'un imprévu qui déborde épuise ; sans imprévus, la réserve n'est que du temps non travaillé.</li>
      </ol>
      <p>La question utile n'est donc pas « quelle est la meilleure stratégie ? », mais <em>« dans laquelle de ces situations suis-je, et quelle hypothèse dois-je vérifier en premier ? »</em></p>
      ${prediction && S && html`<p class="meta">Votre prédiction initiale : ${d.strategies[prediction.premiere?.meilleure || prediction.meilleure]?.libelle}. Qu'est-ce qui vous a surpris ?</p>`}
      <${ChampTexte} libelle="Ma conclusion (conservée dans ce navigateur et dans le dossier local)" multiligne lignes=${4} valeur=${note} surChangement=${setNote} />
    </${Panneau}>`;
}

// ───────────────────────── racine
function Parcours({ ctx }) {
  const depart = ETAPES.some((e) => e.id === ctx.route.segments[1]) ? ctx.route.segments[1] : memoire.etape || "question";
  const [etape, setEtape] = useState(depart);
  const [d, setD] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [surcharges, setSurcharges] = useState(memoire.surcharges || {});
  const [situationId, setSituationId] = useState(memoire.situationId || "reference");
  const [cond, setCond] = useState(memoire.cond || null);
  const [condEnCours, setCondEnCours] = useState(false);
  const [dep, setDep] = useState(memoire.dep || null);
  const [depEnCours, setDepEnCours] = useState(false);
  const [tirages, setTirages] = useState(memoire.tirages || 2000);
  const [graine, setGraine] = useState(memoire.graine ?? 2027);
  const [res, setRes] = useState(memoire.res || null);
  const [enCours, setEnCours] = useState(false);
  const [prediction, setPrediction] = useState(memoire.prediction || null);
  const [decision, setDecision] = useState(memoire.decision || null);
  const [analyse, setAnalyse] = useState(null);
  const [note, setNote] = useState(memoire.note || "");

  useEffect(() => {
    ctx.api.get("/api/parcours/temps").then((x) => {
      x.api = ctx.api; setD(x);
      if (!memoire.decision) setDecision(decisionSansChiffres(x));
      ctx.api.post("/api/carte/analyse", x.carte).then(setAnalyse).catch(() => {});
    }).catch((e) => setErreur(String(e.message || e)));
  }, []);
  useEffect(() => {
    Object.assign(memoire, { etape, surcharges, situationId, cond, dep, tirages, graine, res, prediction, decision, note }); garder(memoire);
    history.replaceState(null, "", `#/parcours/temps/${etape}`);
  }, [etape, surcharges, situationId, cond, dep, tirages, graine, res, prediction, decision, note]);

  const enregistrer = async (contenu) => {
    try {
      const doc = { genre: "parcours-temps", fictif: true, ...contenu };
      if (memoire.idDocument) await ctx.api.put(`/api/documents/parcours/${memoire.idDocument}`, doc);
      else { const r = await ctx.api.post("/api/documents/parcours", doc); memoire.idDocument = r.id; garder(memoire); }
    } catch { /* la sauvegarde locale du navigateur suffit */ }
  };
  const lancer = async () => {
    setEnCours(true); setErreur(null);
    try {
      const r = await ctx.api.post("/api/parcours/temps/simuler", { surcharges, tirages, graine });
      setRes(r);
      // Conditions de bascule : mêmes réglages de la valeur, dans chaque situation nommée.
      const valeurs = Object.fromEntries(Object.entries(surcharges).filter(([k]) => CLES_COMPOSITION.includes(k)));
      setCondEnCours(true); setCond(null);
      ctx.api.post("/api/parcours/temps/situations", { surcharges: valeurs, graine, tirages: 600 }).then(setCond).catch(() => {}).finally(() => setCondEnCours(false));
      setDepEnCours(true); setDep(null);
      ctx.api.post("/api/parcours/temps/dependance", { surcharges, graine, tirages: 500 }).then(setDep).catch(() => {}).finally(() => setDepEnCours(false));
      enregistrer({ prediction, surcharges, graine, tirages, resume: Object.fromEntries(Object.entries(r.resultat.strategies).map(([k, v]) => [k, v.indicateurs.valeur.p50])) });
    } catch (e) { setErreur(String(e.message || e)); } finally { setEnCours(false); }
  };
  const evaluations = res && decision ? Object.fromEntries(Object.entries(res.resultat.strategies).map(([s, v]) => [s, Object.fromEntries(
    Object.entries(d?.criteres_indicateurs || {}).map(([c, k]) => {
      const q = v.indicateurs[k.indicateur];
      return [c, { valeur: q[k.statistique], min: k.statistique === "p10" ? q.p10 : q.p10, max: k.statistique === "p10" ? q.p10 : q.p90, statut: "hypothese" }];
    }))])) : null;

  if (erreur && !d) return html`<${Page}><${Note} type="attention" titre="Le parcours n'a pas pu se charger.">${erreur}</${Note}></${Page}>`;
  if (!d) return html`<${Page}><p class="meta">Chargement du parcours…</p></${Page}>`;
  const i = ETAPES.findIndex((e) => e.id === etape);
  const aller = (id) => { setEtape(id); window.scrollTo({ top: 0 }); };
  const props = { d, res, prediction, surcharges, setSurcharges, situationId, setSituationId, cond, condEnCours, dep, depEnCours, tirages, setTirages, graine, setGraine, lancer, enCours, erreur };
  // Pleine largeur pour les étapes graphiques seulement ; les étapes de lecture restent centrées.
  const large = ["carte", "matrice", "simulation", "comparaison", "consequences"].includes(etape);
  return html`<${Page} largeur=${large ? "large" : "normale"} classe="pt-parcours">
    <${EnTete} surtitre="Parcours de référence · personnage fictif" titre="Le temps d'Inès"
      chapeau="Comment répartir intelligemment une quantité limitée de temps entre plusieurs objectifs d'apprentissage et plusieurs projets ?" />
    <nav class="pt-etapes" aria-label="Étapes du parcours">${ETAPES.map((e) => html`<button type="button" class=${"pt-etape" + (e.id === etape ? " actif" : "")}
      aria-current=${e.id === etape ? "step" : null} onClick=${() => aller(e.id)}>${e.libelle}</button>`)}</nav>
    <div class="pt-contenu">
      ${etape === "question" && html`<${EtapeQuestion} d=${d} />`}
      ${etape === "carte" && html`<${EtapeCarte} d=${d} analyse=${analyse} />`}
      ${etape === "matrice" && decision && html`<${EtapeMatrice} d=${d} decision=${decision} evaluations=${prediction ? evaluations : null} surDecision=${setDecision} />
        ${!prediction && evaluations && html`<p class="meta">Les évaluations chiffrées apparaîtront ici une fois votre prédiction notée (étape 4).</p>`}`}
      ${etape === "prediction" && html`<${EtapePrediction} d=${d} prediction=${prediction} surPrediction=${(p) => { setPrediction(p); enregistrer({ prediction: p }); }} />`}
      ${etape === "simulation" && html`<${EtapeSimulation} ...${props} />`}
      ${etape === "comparaison" && html`<${EtapeComparaison} d=${d} surcharges=${surcharges} graine=${graine} />`}
      ${etape === "consequences" && html`<${EtapeConsequences} d=${d} res=${res} />`}
      ${etape === "limites" && html`<${EtapeLimites} d=${d} res=${res} />`}
      ${etape === "retenir" && html`<${EtapeRetenir} d=${d} res=${res} prediction=${prediction} note=${note} setNote=${(v) => { setNote(v); }} />`}
    </div>
    <div class="pt-navigation">
      ${i > 0 ? html`<${Bouton} variante="secondaire" surClic=${() => aller(ETAPES[i - 1].id)}>← ${ETAPES[i - 1].libelle}</${Bouton}>` : html`<span></span>`}
      ${i < ETAPES.length - 1 && html`<${Bouton} surClic=${() => aller(ETAPES[i + 1].id)}>${ETAPES[i + 1].libelle} →</${Bouton}>`}
    </div>
  </${Page}>`;
}

function chargerStyle() {
  if (document.getElementById("pt-style")) return;
  const l = document.createElement("link");
  l.id = "pt-style"; l.rel = "stylesheet"; l.href = "/web/modules/parcours/parcours.css";
  document.head.appendChild(l);
}

export function monter(racine, ctx) {
  chargerStyle();
  render(html`<${Parcours} ctx=${ctx} />`, racine);
  return () => render(null, racine);
}
