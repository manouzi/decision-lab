// Simulation Playground (propriété : modélisation ; les fichiers <id>.js appartiennent à l'auteur de l'expérience).
// Format commun : src/decision_lab/simulation/experiences/__init__.py.
import { render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { html, Page, EnTete, Panneau, Curseur, Selecteur, Bouton, Note, BlocHypotheses, Chiffre, Prediction } from "@ui/composants.js";
import * as G from "@ui/graphiques.js";

const fmt = G.formatNombre;
const CLE = "dl-experiences";
const memoire = (() => { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch { return {}; } })();
const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(memoire)); } catch {} };

function Graphe({ g }) {
  const ref = useRef(null);
  useEffect(() => {
    const f = G[g.type];
    if (!ref.current || typeof f !== "function") return;
    const inst = f(ref.current, g.donnees, { ...(g.options || {}), titre: g.titre });
    return () => inst.detruire();
  }, [JSON.stringify(g)]);
  return html`<figure class="xp-figure">${g.titre && html`<figcaption>${g.titre}</figcaption>`}<div ref=${ref}></div></figure>`;
}

function SurMesure({ id, reponse, fiche }) {
  const ref = useRef(null);
  useEffect(() => {
    let detruire = null;
    import(`/web/modules/experiences/${id}.js`).then((m) => { if (ref.current && m.rendre) detruire = m.rendre(ref.current, reponse, { fiche, html }); })
      .catch((e) => { if (ref.current) ref.current.textContent = "Rendu sur mesure indisponible : " + e; });
    return () => { if (typeof detruire === "function") detruire(); };
  }, [id, JSON.stringify(reponse.resultat)]);
  return html`<div ref=${ref}></div>`;
}

const libelleChoix = (fiche, v) => fiche.prediction.choix?.find((c) => c.valeur === v)?.libelle ?? v;

function PredictionChoix({ fiche, prediction, surPrediction, reponse }) {
  const [v, setV] = useState(prediction ?? "");
  if (prediction == null) return html`<section class="dl-prediction">
    <div class="surtitre">Avant de regarder</div><p class="question">${fiche.prediction.question}</p>
    <div class="xp-choix">${fiche.prediction.choix.map((c) => html`<label><input type="radio" name="pred" value=${c.valeur} checked=${v === c.valeur} onChange=${() => setV(c.valeur)} /> ${c.libelle}</label>`)}</div>
    <${Bouton} desactive=${!v} surClic=${() => surPrediction(v)}>Je m'engage</${Bouton}>
    <p class="verrou">Le résultat reste masqué tant que vous n'avez pas noté votre prédiction.</p></section>`;
  return html`<section class="dl-prediction"><div class="surtitre">Votre prédiction</div><p class="question">${fiche.prediction.question}</p>
    <div class="ecart"><span class="meta">Vous<b>${libelleChoix(fiche, prediction)}</b></span>
    ${reponse != null && html`<span class="meta">Simulation (réglages par défaut de la question)<b>${libelleChoix(fiche, reponse)}</b></span>`}</div></section>`;
}

function Experience({ ctx, id }) {
  const [fiche, setFiche] = useState(null);
  const etat = memoire[id] || (memoire[id] = {});
  const [params, setParams] = useState(etat.params || {});
  const [graine, setGraine] = useState(etat.graine ?? 2027);
  const [prediction, setPrediction] = useState(etat.prediction ?? null);
  const [rep, setRep] = useState(null);
  const [repDefaut, setRepDefaut] = useState(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState(null);
  useEffect(() => { ctx.api.get(`/api/experiences/${id}`).then((f) => {
    setFiche(f);
    if (!etat.params || !Object.keys(etat.params).length) setParams(Object.fromEntries(f.parametres.map((p) => [p.id, p.defaut])));
  }).catch((e) => setErreur(String(e))); }, [id]);
  useEffect(() => { Object.assign(etat, { params, graine, prediction }); garder(); }, [params, graine, prediction]);
  const lancer = async () => {
    setEnCours(true); setErreur(null);
    try {
      setRep(await ctx.api.post(`/api/experiences/${id}/simuler`, { parametres: params, graine }));
      if (!repDefaut) ctx.api.post(`/api/experiences/${id}/simuler`, { graine, comparer: false }).then(setRepDefaut);
    } catch (e) { setErreur(String(e.message || e)); } finally { setEnCours(false); }
  };
  useEffect(() => { if (fiche && prediction != null && !rep) lancer(); }, [fiche, prediction]);
  if (erreur && !fiche) return html`<${Page}><${Note} type="attention">${erreur}</${Note}></${Page}>`;
  if (!fiche) return html`<${Page}><p class="meta">Chargement…</p></${Page}>`;
  const R = rep?.resultat;
  const repQuestion = repDefaut?.resultat?.reponse;
  const comp = R?.comparaison || [];
  const colonnes = [...new Set(comp.flatMap((c) => c.chiffres.map((x) => x.libelle)))];
  const superpose = comp.length && comp.every((c) => c.graphique?.type === "courbes") ? {
    type: "courbes", titre: (comp[0].graphique.titre || "") + " — situations comparées",
    donnees: { series: comp.flatMap((c) => c.graphique.donnees.series.slice(0, 1).map((s) => ({ nom: c.libelle, points: s.points }))) },
    options: comp[0].graphique.options } : null;
  return html`<${Page} largeur="large" classe="xp-page">
    <p class="meta"><a href="#/experiences">← Toutes les expériences</a></p>
    <${EnTete} surtitre=${`Expérience ${fiche.numero}`} titre=${fiche.titre} chapeau=${fiche.sous_titre} />
    <div class="xp-grille">
      <div>
        <${Panneau} titre="Le problème">${fiche.probleme.split("\n\n").map((t) => html`<p>${t}</p>`)}</${Panneau}>
        ${fiche.prediction.type === "choix"
          ? html`<${PredictionChoix} fiche=${fiche} prediction=${prediction} surPrediction=${setPrediction} reponse=${repQuestion} />`
          : html`<${Prediction} question=${fiche.prediction.question} min=${fiche.prediction.min} max=${fiche.prediction.max} pas=${fiche.prediction.pas}
              unite=${fiche.prediction.unite} valeurInitiale=${prediction ?? undefined} valeurReelle=${repQuestion} format=${(v) => fmt(v)}
              surPrediction=${(v) => setPrediction(v)}><span class="meta">Réponse calculée par la simulation avec les réglages de la question.</span></${Prediction}>`}
        <${Panneau} titre="Paramètres" variante="filet">
          ${fiche.parametres.map((p) => p.choix
            ? html`<${Selecteur} libelle=${p.libelle} valeur=${params[p.id]} options=${p.choix} aide=${p.aide} surChangement=${(v) => setParams({ ...params, [p.id]: v })} />`
            : html`<${Curseur} libelle=${p.libelle} valeur=${params[p.id] ?? p.defaut} min=${p.min} max=${p.max} pas=${p.pas} unite=${p.unite || ""} aide=${p.aide}
                format=${(v) => fmt(v)} surChangement=${(v) => setParams({ ...params, [p.id]: v })} />`)}
          <div class="xp-lancer">
            <label class="dl-champ"><span class="dl-libelle"><span>Graine</span></span>
              <input class="dl-saisie" type="number" value=${graine} onChange=${(e) => setGraine(Math.max(0, Math.floor(Number(e.currentTarget.value) || 0)))} /></label>
            <${Bouton} surClic=${lancer} desactive=${enCours}>${enCours ? "Simulation…" : prediction == null ? "Simuler sans prédire" : "Relancer la simulation"}</${Bouton}>
            <${Bouton} variante="discret" surClic=${() => setParams(Object.fromEntries(fiche.parametres.map((p) => [p.id, p.defaut])))}>Réglages par défaut</${Bouton}>
          </div>
        </${Panneau}>
      </div>
      <div>
        ${erreur && html`<${Note} type="attention">${erreur}</${Note}>`}
        ${!R && html`<${Note} type="info">Notez votre prédiction, puis la simulation se lance. Vous pourrez ensuite modifier les paramètres.</${Note}>`}
        ${R && html`
          <${Panneau} titre="Résultats" meta=${`graine ${rep.graine}${rep.tirages ? " · " + rep.tirages.toLocaleString("fr-FR") + " tirages" : ""}`}>
            <div class="xp-chiffres">${R.chiffres.map((c) => html`<${Chiffre} libelle=${c.libelle} valeur=${c.valeur} unite=${c.unite || ""} format=${(v) => fmt(v)} />`)}</div>
            ${R.commentaire && html`<p class="xp-commentaire">${R.commentaire}</p>`}
            ${fiche.rendu_sur_mesure ? html`<${SurMesure} id=${id} reponse=${rep} fiche=${fiche} />` : R.graphiques.map((g) => html`<${Graphe} g=${g} />`)}
          </${Panneau}>
          ${comp.length > 0 && html`<${Panneau} titre="Comparer plusieurs situations" variante="filet" meta="mêmes réglages, un paramètre change">
            ${superpose && html`<${Graphe} g=${superpose} />`}
            <table class="xp-table"><thead><tr><th>Situation</th>${colonnes.map((l) => html`<th>${l}</th>`)}</tr></thead>
              <tbody>${comp.map((s) => html`<tr><td>${s.libelle}</td>${colonnes.map((l) => { const c = s.chiffres.find((x) => x.libelle === l);
                return html`<td class="mono">${c ? fmt(c.valeur) + (c.unite ? "\u202f" + c.unite : "") : "—"}</td>`; })}</tr>`)}</tbody></table>
          </${Panneau}>`}
          <${Panneau} titre="Mécanismes" variante="filet"><ul>${fiche.mecanismes.map((m) => html`<li>${m}</li>`)}</ul></${Panneau}>
          <${Panneau} titre="Application concrète" variante="retrait"><p>${fiche.application}</p></${Panneau}>
          <${BlocHypotheses} reponse=${rep} />`}
      </div>
    </div>
  </${Page}>`;
}

// Expériences 4, 8, 9 : construites par « decision » dans le Studio (web/modules/studio/experiences/).
const EXTERNES = [
  { numero: 4, titre: "Quand chacun optimise pour soi", question: "Pourquoi des choix individuellement raisonnables donnent-ils un mauvais résultat collectif ?", lien: "#/studio/experience/collectif" },
  { numero: 8, titre: "Coopérer ou trahir, quand on se recroise", question: "Quand la coopération devient-elle payante ?", lien: "#/studio/experience/cooperation" },
  { numero: 9, titre: "Décider vite, ou chercher encore ?", question: "Combien vaut une information de plus ?", lien: "#/studio/experience/information" },
];
// Questions concrètes, plutôt que des sous-titres : elles disent ce que l'expérience fait comprendre.
const QUESTIONS = {
  1: "Pourquoi réviser juste avant un test fait-il oublier si vite ?",
  2: "Pourquoi mener tout de front retarde-t-il chaque livraison ?",
  3: "Pourquoi un phénomène « presque invisible » peut-il tout envahir en quelques jours ?",
  5: "Pourquoi 90 % d'occupation n'est-il pas presque comme 80 % ?",
  6: "Pourquoi une panne reste-t-elle locale… ou devient-elle générale ?",
  7: "Pourquoi deux groupes presque identiques finissent-ils à l'opposé ?",
  10: "Vaut-il mieux viser juste ou tenir bon ?",
};
const FAMILLES = [
  { titre: "Le temps ne s'additionne pas", question: "Pourquoi la même heure ne vaut-elle pas la même chose selon le moment ?", numeros: [1, 2, 3] },
  { titre: "Quand un système bascule", question: "Pourquoi un petit changement provoque-t-il parfois un grand effet ?", numeros: [5, 6, 7] },
  { titre: "Décider avec les autres, décider sans tout savoir", question: "Quand l'intérêt de chacun s'oppose-t-il à celui de tous ?", numeros: [4, 8, 9] },
  { titre: "Se préparer à plusieurs futurs", question: "Vaut-il mieux viser juste ou tenir bon ?", numeros: [10] },
];
const jourDeLAnnee = () => Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);

function Liste({ ctx }) {
  const [liste, setListe] = useState([]);
  useEffect(() => { ctx.api.get("/api/experiences").then((l) => setListe([...l.map((e) => ({ ...e, lien: "#/experiences/" + e.id, question: QUESTIONS[e.numero] || e.sous_titre })), ...EXTERNES]
    .sort((a, b) => a.numero - b.numero))); }, []);
  if (!liste.length) return html`<${Page} classe="xp-page"><p class="meta">Chargement…</p></${Page}>`;
  const par = Object.fromEntries(liste.map((e) => [e.numero, e]));
  const jour = liste[jourDeLAnnee() % liste.length]; // rotation quotidienne déterministe
  const ligne = (e) => html`<li class="xp-ligne"><span class="chiffre xp-num">${e.numero}</span>
    <div><a class="xp-titre" href=${e.lien}>${e.titre}</a><p class="prose xp-q">${e.question}</p>
      <p class="meta">5 min · prédire, simuler, comparer${e.id && memoire[e.id]?.prediction != null ? " · prédiction notée" : ""}</p></div></li>`;
  return html`<${Page} classe="xp-page">
    <${EnTete} surtitre="Simulation Playground" titre="Comprendre les systèmes par l'expérience"
      chapeau="Chaque expérience pose un problème, vous demande une prédiction, puis lance une vraie simulation. La surprise fait partie de l'apprentissage." />
    <section class="xp-jour" aria-label="Expérience du jour">
      <p class="surtitre">Expérience du jour</p>
      <h2><a href=${jour.lien}>${jour.titre}</a></h2>
      <p class="chapeau">${jour.question}</p>
      <${Bouton} href=${jour.lien}>Prédire, puis simuler</${Bouton}>
    </section>
    ${FAMILLES.map((f) => html`<section class="xp-famille">
      <h2>${f.titre}</h2><p class="xp-famille-q">${f.question}</p>
      <ol class="xp-lignes">${f.numeros.map((n) => par[n]).filter(Boolean).map(ligne)}</ol></section>`)}
  </${Page}>`;
}

export function monter(racine, ctx) {
  if (!document.getElementById("xp-style")) {
    const l = document.createElement("link"); l.id = "xp-style"; l.rel = "stylesheet"; l.href = "/web/modules/experiences/experiences.css"; document.head.appendChild(l);
  }
  const id = ctx.route.segments[0];
  render(id ? html`<${Experience} ctx=${ctx} id=${id} />` : html`<${Liste} ctx=${ctx} />`, racine);
  return () => render(null, racine);
}
