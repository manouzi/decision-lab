// Dossiers : une question devient un dossier qui relie les lentilles.
// Routes : #/dossiers (liste et création), #/dossiers/<id> (page du dossier).
import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { html, feuille, dateCourte, LENTILLES, Etiquette, Erreur } from "./commun.js";

feuille("/web/modules/dossiers/dossiers.css");

function NouvelleQuestion({ api, naviguer }) {
  const [question, setQuestion] = useState("");
  const [erreur, setErreur] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  async function creer(ev) {
    ev.preventDefault();
    if (!question.trim()) return;
    setEnvoi(true);
    try {
      const d = await api.post("/api/dossiers", { question });
      naviguer(`dossiers/${d.id}`);
    } catch (e) { setErreur(e); setEnvoi(false); }
  }
  return html`<form class="dl-panneau dossiers-nouvelle" onSubmit=${creer}>
    <label for="dossiers-question" class="dossiers-titre-champ">Quelle question voulez-vous éclaircir ?</label>
    <textarea class="dl-saisie" id="dossiers-question" rows="2" maxlength="2000" value=${question}
      placeholder="Par exemple : comment répartir mon temps entre apprentissage et projets ?"
      onInput=${(e) => setQuestion(e.target.value)}></textarea>
    <p class="dossiers-aide">Une simple question suffit. L'objectif, l'horizon et les lentilles (carte, décision, futurs…) s'ajoutent ensuite, à votre rythme.</p>
    <div class="dossiers-actions"><button class="dl-bouton" disabled=${envoi || !question.trim()}>Ouvrir un dossier</button></div>
    <${Erreur} erreur=${erreur} />
  </form>`;
}

function Liste({ api, naviguer }) {
  const [dossiers, setDossiers] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [bilan, setBilan] = useState(null);
  const charger = () => api.get("/api/dossiers").then(setDossiers, setErreur);
  useEffect(() => { charger(); }, []);
  async function exemples() {
    try { setBilan(await api.post("/api/systeme/exemples")); charger(); } catch (e) { setErreur(e); }
  }
  return html`<main class="dl-page dossiers-liste">
    <header class="dl-entete"><div>
      <p class="surtitre">Dossiers</p>
      <h1>Vos questions en cours</h1>
      <p class="chapeau">Un dossier rassemble tout ce qui éclaire une même question : la carte du système, la décision, les futurs possibles, la stratégie, les critiques et le journal.</p>
    </div></header>
    <${NouvelleQuestion} api=${api} naviguer=${naviguer} />
    <${Erreur} erreur=${erreur} />
    ${dossiers && dossiers.length === 0 && html`<section class="dl-panneau dossiers-vide">
      <p>Aucun dossier pour l'instant.</p>
      <button class="dl-bouton dl-bouton--secondaire" onClick=${exemples}>Installer les exemples fictifs</button>
      <p class="dossiers-aide">Les exemples (Inès Marchal, Théo Brun, Atelier Ferrand) sont inventés et marqués comme tels. Ils n'écrasent jamais vos données.</p>
    </section>`}
    ${bilan && html`<p class="dossiers-note">${bilan.installes.length} exemple(s) installé(s)${bilan.preserves.length ? `, ${bilan.preserves.length} laissé(s) en l'état car modifié(s)` : ""}.</p>`}
    ${dossiers && dossiers.length > 0 && html`<ol class="dossiers-liste-ed" aria-label="Dossiers, du plus récemment modifié au plus ancien">
      ${dossiers.map((d) => {
        const lentilles = LENTILLES.filter((l) => d.lentilles[l.genre]).map((l) => l.libelle.toLowerCase() + (d.lentilles[l.genre] > 1 ? ` (${d.lentilles[l.genre]})` : ""));
        const r = d.prochaine_reevaluation;
        return html`<li key=${d.id}><a href=${`#/dossiers/${d.id}`}>
          <span class="dossiers-question">${d.question}</span>
          <span class="meta">modifié le ${dateCourte(d.modifie)}${d.horizon ? ` · horizon ${d.horizon}` : ""} · ${lentilles.length ? lentilles.join(", ") : "aucune lentille encore"}${d.fictif ? " · exemple fictif" : ""}</span>
          ${r && html`<span class=${"meta" + (r.en_retard ? " dossiers-retard" : "")}>réévaluation ${r.en_retard ? "attendue depuis le" : "prévue le"} ${dateCourte(r.date)} : ${r.titre}</span>`}
          <span class="dossiers-fleche" aria-hidden="true">→</span>
        </a></li>`;
      })}
    </ol>`}
  </main>`;
}

function Champ({ libelle, valeur, surChangement, multiligne, aide }) {
  const id = "dossiers-c-" + libelle.replace(/\W+/g, "-");
  return html`<div class="dossiers-champ">
    <label for=${id}>${libelle}</label>
    ${multiligne
      ? html`<textarea class="dl-saisie" id=${id} rows="3" value=${valeur || ""} onInput=${(e) => surChangement(e.target.value)}></textarea>`
      : html`<input class="dl-saisie" id=${id} value=${valeur || ""} onInput=${(e) => surChangement(e.target.value)} />`}
    ${aide && html`<small class="dossiers-aide">${aide}</small>`}
  </div>`;
}

function Lentille({ l, docs, dossier, modules, api, surMaj, compact = false }) {
  const [choix, setChoix] = useState(null);
  const [candidats, setCandidats] = useState(null);
  const [erreur, setErreur] = useState(null);
  const disponible = modules.some((m) => m.id === l.module);
  async function proposer() {
    try {
      const tous = await api.get(`/api/documents/${l.genre}`);
      setCandidats(tous.filter((d) => !docs.some((x) => x.id === d.id)));
    } catch (e) { setErreur(e); }
  }
  async function lier() {
    if (!choix) return;
    try { surMaj(await api.post(`/api/dossiers/${dossier.id}/liens`, { genre: l.genre, id: choix })); setCandidats(null); }
    catch (e) { setErreur(e); }
  }
  async function delier(id) {
    try { surMaj(await api.del(`/api/dossiers/${dossier.id}/liens/${l.genre}/${id}`)); } catch (e) { setErreur(e); }
  }
  const titreDoc = (d) => d.titre || d.contenu?.titre || d.contenu?.question || d.contenu?.situation || d.id;
  if (compact) return html`<li><span>${l.libelle}</span>
    ${candidats === null
      ? html`<button class="dossiers-lien-bouton" onClick=${proposer}>choisir un document</button>`
      : candidats.length === 0 ? html`<span class="meta">aucun document de ce genre</span>`
        : html`<span class="dossiers-lier"><select class="dl-saisie" aria-label=${"Document à lier : " + l.libelle} onChange=${(e) => setChoix(e.target.value)}>
            <option value="">choisir…</option>
            ${candidats.map((c) => html`<option value=${c.id}>${titreDoc(c)}${c.contenu?.fictif ? " (fictif)" : ""}</option>`)}
          </select><button class="dl-bouton dl-bouton--secondaire" disabled=${!choix} onClick=${lier}>lier</button></span>`}
    <${Erreur} erreur=${erreur} /></li>`;
  return html`<li class="dossiers-lentille">
    <div class="dossiers-lentille-tete">
      <h3>${l.libelle}</h3><span class="dossiers-aide">${l.aide}</span>
    </div>
    ${docs.length > 0 && html`<ul class="dossiers-docs">${docs.map((d) => html`<li key=${d.id}>
      ${d.manquant
        ? html`<span class="dossiers-manquant">document introuvable (${d.id}) — supprimé ?</span>`
        : disponible ? html`<a href=${`#/${l.module}/${d.id}`}>${d.titre}</a>` : html`<span>${d.titre}</span>`}
      <${Etiquette} fictif=${d.fictif && !dossier.contenu.fictif} />
      ${!d.lie && html`<span class="dossiers-aide" title="Ce document pointe vers le dossier">rattaché</span>`}
      ${d.lie && html`<button class="dossiers-lien-bouton" onClick=${() => delier(d.id)} title="Retirer du dossier (le document est conservé)">délier</button>`}
    </li>`)}</ul>`}
    <div class="dossiers-actions">
      ${disponible
        ? (l.unique && docs.length ? null : html`<a class="dl-bouton dl-bouton--secondaire" href=${`#/${l.creation || l.module}?dossier=${dossier.id}`}>${docs.length ? "Ajouter" : "Commencer"}</a>`)
        : html`<span class="dossiers-aide">module pas encore disponible</span>`}
      ${candidats === null
        ? html`<button class="dossiers-lien-bouton" onClick=${proposer}>lier un document existant</button>`
        : candidats.length === 0
          ? html`<span class="dossiers-aide">aucun autre document de ce genre</span>`
          : html`<span class="dossiers-lier"><select class="dl-saisie" aria-label=${"Document à lier : " + l.libelle} onChange=${(e) => setChoix(e.target.value)}>
              <option value="">choisir…</option>
              ${candidats.map((c) => html`<option value=${c.id}>${titreDoc(c)}${c.contenu?.fictif ? " (fictif)" : ""}</option>`)}
            </select><button class="dl-bouton dl-bouton--secondaire" disabled=${!choix} onClick=${lier}>lier</button></span>`}
    </div>
    <${Erreur} erreur=${erreur} />
  </li>`;
}

function Page({ id, api, naviguer, modules }) {
  const [d, setD] = useState(null);
  const [brouillon, setBrouillon] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [enregistre, setEnregistre] = useState(false);
  useEffect(() => { api.get(`/api/dossiers/${id}`).then(setD, setErreur); }, [id]);
  if (erreur && !d) return html`<main class="dl-page dossiers-page"><a href="#/dossiers">← Dossiers</a><${Erreur} erreur=${erreur} /></main>`;
  if (!d) return html`<main class="dl-page dossiers-page"><p class="dossiers-aide">Chargement…</p></main>`;
  const c = d.contenu;
  const b = brouillon || c;
  const pleines = LENTILLES.filter((l) => (d.lentilles[l.genre] || []).length > 0);
  const vides = LENTILLES.filter((l) => !(d.lentilles[l.genre] || []).length);
  const maj = (cle) => (v) => { setBrouillon({ ...b, [cle]: v }); setEnregistre(false); };
  async function enregistrer() {
    try {
      const { question, objectif, horizon, contexte } = b;
      setD(await api.patch(`/api/dossiers/${id}`, { question, objectif, horizon, contexte }));
      setBrouillon(null); setEnregistre(true);
    } catch (e) { setErreur(e); }
  }
  return html`<main class="dl-page dossiers-page">
    <nav class="dossiers-fil"><a href="#/dossiers">← Dossiers</a></nav>
    <header class="dl-entete"><div>
      <p class="surtitre">Dossier${c.fictif ? " · exemple fictif" : ""}</p>
      <h1>${c.question}</h1>
      ${(c.objectif || c.horizon) && html`<p class="chapeau">${c.objectif}${c.objectif && c.horizon ? " — " : ""}${c.horizon && `horizon : ${c.horizon}`}</p>`}
      ${c.parcours && modules.some((m) => m.id === "parcours") && html`<div class="dossiers-actions">
        <a class="dl-bouton" href=${`#/parcours/${c.parcours}`}>Suivre le parcours guidé</a>
        <span class="dossiers-aide">La question pas à pas : carte, décision, prédiction, simulation, conséquences.</span></div>`}
    </div></header>
    <section aria-labelledby="dossiers-lent">
      <h2 id="dossiers-lent">Lentilles</h2>
      <p class="dossiers-aide">Chaque lentille éclaire la question sous un angle différent. Aucune n'est obligatoire ; l'ordre est celui du parcours, pas une hiérarchie.</p>
      ${pleines.length > 0 && html`<ul class="dossiers-lentilles">${pleines.map((l) => html`<${Lentille} key=${l.genre} l=${l} docs=${d.lentilles[l.genre]}
        dossier=${d} modules=${modules} api=${api} surMaj=${setD} />`)}</ul>`}
      ${vides.length > 0 && html`<div class="dossiers-vides">
        <p><span class="meta">${pleines.length ? "Pas encore ouvertes" : "Aucune lentille ouverte"} :</span> ${vides.map((l, k) => html`${k ? " · " : ""}${
          modules.some((m) => m.id === l.module)
            ? html`<a href=${`#/${l.creation || l.module}?dossier=${d.id}`} title=${l.aide}>${l.libelle}</a>`
            : html`<span title="module pas encore disponible">${l.libelle}</span>`}`)}</p>
        <details><summary class="meta">lier un document existant à l'une d'elles</summary>
          <ul class="dossiers-lier-vides">${vides.map((l) => html`<${Lentille} key=${l.genre} l=${l} docs=${[]} compact
            dossier=${d} modules=${modules} api=${api} surMaj=${setD} />`)}</ul></details>
      </div>`}
    </section>
    <div class="dossiers-grille">
      <section class="dl-panneau" aria-labelledby="dossiers-cadre">
        <h2 id="dossiers-cadre">Cadrage</h2>
        ${brouillon ? html`
          <${Champ} libelle="Question" valeur=${b.question} surChangement=${maj("question")} multiligne />
          <${Champ} libelle="Objectif" valeur=${b.objectif} surChangement=${maj("objectif")} aide="Ce que vous cherchez à obtenir, en une phrase." />
          <${Champ} libelle="Horizon" valeur=${b.horizon} surChangement=${maj("horizon")} aide="Par exemple : 6 mois, 3 ans." />
          <${Champ} libelle="Contexte" valeur=${b.contexte} surChangement=${maj("contexte")} multiligne />
          <div class="dossiers-actions">
            <button class="dl-bouton" disabled=${!(b.question || "").trim()} onClick=${enregistrer}>Enregistrer</button>
            <button class="dossiers-lien-bouton" onClick=${() => setBrouillon(null)}>annuler</button>
          </div>` : html`
          <dl class="dossiers-cadrage">
            <dt class="meta">Objectif</dt><dd class="prose">${c.objectif || html`<span class="meta">non précisé</span>`}</dd>
            <dt class="meta">Horizon</dt><dd class="prose">${c.horizon || html`<span class="meta">non précisé</span>`}</dd>
            <dt class="meta">Contexte</dt><dd class="prose">${c.contexte || html`<span class="meta">non précisé</span>`}</dd>
          </dl>
          <div class="dossiers-actions">
            <button class="dl-bouton dl-bouton--secondaire" onClick=${() => { setBrouillon({ ...c }); setEnregistre(false); }}>Modifier le cadrage</button>
            ${enregistre && html`<span class="meta">Enregistré (révision ${d.revision} ; l'ancienne version est conservée).</span>`}
          </div>`}
        <${Erreur} erreur=${erreur} />
      </section>
      <aside class="dl-panneau" aria-labelledby="dossiers-reev">
        <h2 id="dossiers-reev">Prochaines réévaluations</h2>
        ${d.reevaluations.length === 0
          ? html`<p class="dossiers-aide">Aucune. Une décision consignée au journal avec une date de réévaluation apparaîtra ici.</p>`
          : html`<ul class="dossiers-reevals">${d.reevaluations.map((r) => html`<li class=${r.en_retard ? "dossiers-retard" : ""}>
              <a href=${`#/journal/${r.id}`}>${r.titre}</a><span class="meta">${r.en_retard ? "depuis le " : ""}${dateCourte(r.date)}</span></li>`)}</ul>`}
      </aside>
    </div>
  </main>`;
}

export function monter(racine, ctx) {
  const { api } = ctx;
  const [id] = ctx.route.segments;
  render(id
    ? html`<${Page} id=${id} api=${api} naviguer=${ctx.naviguer} modules=${ctx.modules} />`
    : html`<${Liste} api=${api} naviguer=${ctx.naviguer} />`, racine);
  return () => render(null, racine);
}
