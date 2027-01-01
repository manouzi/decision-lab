// Journal des décisions (mandat §10).
// Routes : #/journal (liste) · #/journal/nouvelle?dossier=<id> · #/journal/calibration · #/journal/<id>
import { render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Note } from "@ui/composants.js";
import { Exercices } from "./exercices.js";
import { html, feuille, dateCourte, aujourdhui, Etiquette, Erreur, enListe, enTexte } from "@modules/dossiers/commun.js";

feuille("/web/modules/dossiers/dossiers.css");
feuille("/web/modules/journal/journal.css");

const CONFIANCE = { faible: "faible", moyenne: "moyenne", forte: "forte" };
const STATUTS = [["hypothese", "Hypothèse"], ["observation", "Observation"], ["fait", "Fait établi"], ["intuition", "Intuition"]];
const ETATS = { en_cours: "en cours", a_reevaluer: "à réévaluer", resolue: "résultat documenté" };
export const pc = (p) => (p == null ? "—" : `${Math.round(p * 100)} %`);
export const nb = (x, d = 3) => (x == null ? "—" : x.toLocaleString("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: d }));

// ---------------------------------------------------------------- liste
function Liste({ api, route }) {
  const dossier = route.requete.get("dossier");
  const [entrees, setEntrees] = useState(null);
  const [dues, setDues] = useState([]);
  const [erreur, setErreur] = useState(null);
  useEffect(() => {
    api.get("/api/journal" + (dossier ? `?dossier=${encodeURIComponent(dossier)}` : "")).then(setEntrees, setErreur);
    api.get("/api/journal/a-reevaluer").then(setDues, () => {});
  }, [dossier]);
  return html`<main class="dl-page journal-page">
    <header class="dl-entete"><div>
      <p class="surtitre">Journal des décisions</p>
      <h1>Ce qui a été décidé, prévu, puis observé</h1>
      <p class="chapeau">Consigner une décision au moment où on la prend — avec ses hypothèses et des prévisions chiffrées — permet plus tard de la juger sur ce qui était connaissable, et non sur son seul résultat.</p>
      <div class="dossiers-actions">
        <a class="dl-bouton" href=${"#/journal/nouvelle" + (dossier ? `?dossier=${dossier}` : "")}>Consigner une décision</a>
        <a class="dl-bouton dl-bouton--secondaire" href="#/journal/calibration">Calibration de mes prévisions</a>
        <a class="dl-bouton dl-bouton--secondaire" href="#/journal/exercices">S'entraîner</a>
        ${dossier && html`<a href=${`#/dossiers/${dossier}`}>← revenir au dossier</a>`}
      </div>
    </div></header>
    <${Erreur} erreur=${erreur} />
    ${dues.length > 0 && html`<section class="dl-panneau journal-dues" aria-labelledby="journal-dues">
      <h2 id="journal-dues">À réévaluer</h2>
      <ul class="dossiers-reevals">${dues.map((d) => html`<li class=${d.en_retard ? "dossiers-retard" : ""}>
        <a href=${`#/journal/${d.id}`}>${d.titre}</a> <span>${d.en_retard ? "attendue depuis le " : "le "}${dateCourte(d.date_reevaluation)}</span></li>`)}</ul>
    </section>`}
    ${entrees && entrees.length === 0 && html`<p class="dl-panneau">Aucune entrée. Commencez par une décision récente, même modeste.</p>`}
    ${entrees && entrees.length > 0 && entrees.some((e) => e.contenu.fictif) && html`<${Note} type="info">
      ${entrees.every((e) => e.contenu.fictif) ? "Toutes ces entrées sont fictives : des exemples inventés (Théo Brun) pour découvrir le journal."
        : "Les entrées marquées « fictif » sont des exemples inventés ; les autres sont les vôtres."}</${Note}>`}
    ${entrees && entrees.length > 0 && html`<table class="journal-table">
      <caption class="dossiers-aide">Entrées par date de décision, de la plus récente à la plus ancienne.</caption>
      <thead><tr><th>Date</th><th>Décision</th><th>Confiance</th><th>Prévisions</th><th>État</th></tr></thead>
      <tbody>${entrees.map((e) => html`<tr key=${e.id}>
        <td class="journal-nowrap chiffre">${e.contenu.date}</td>
        <td><a href=${`#/journal/${e.id}`}>${e.contenu.titre}</a>${!entrees.every((x) => x.contenu.fictif) && html` <${Etiquette} fictif=${e.contenu.fictif} />`}</td>
        <td>${CONFIANCE[e.contenu.confiance]}</td>
        <td><span class="chiffre">${e.comparaison.resolues}/${e.contenu.previsions.length}</span> résolues</td>
        <td><span class=${"journal-etat journal-etat-" + e.etat}>${ETATS[e.etat]}</span></td>
      </tr>`)}</tbody></table>`}
  </main>`;
}

// ---------------------------------------------------------------- formulaire
const vide = (dossier) => ({
  titre: "", date: aujourdhui(), dossier: dossier || null, situation: "", informations: [], hypotheses: [],
  options: [], option_choisie: null, decision: "", raisons: [], confiance: "moyenne", resultats_anticipes: "",
  previsions: [], risques: [], date_reevaluation: "", fictif: false, etiquettes: [], resultat: null, diagnostic: null,
});

function Zone({ id, libelle, aide, valeur, surChangement, lignes = 3 }) {
  return html`<div class="dossiers-champ"><label for=${id}>${libelle}</label>
    <textarea class="dl-saisie" id=${id} rows=${lignes} value=${valeur} onInput=${(e) => surChangement(e.target.value)}></textarea>
    ${aide && html`<small class="dossiers-aide">${aide}</small>`}</div>`;
}

function Formulaire({ api, naviguer, initial, id }) {
  const [e, setE] = useState(initial);
  const [erreur, setErreur] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const maj = (cle) => (v) => setE((x) => ({ ...x, [cle]: v }));
  const majListe = (cle, i, champ) => (v) => setE((x) => ({ ...x, [cle]: x[cle].map((o, j) => (j === i ? { ...o, [champ]: v } : o)) }));
  const retirer = (cle, i) => setE((x) => ({ ...x, [cle]: x[cle].filter((_, j) => j !== i) }));
  const prochainId = (l, p) => p + (Math.max(0, ...l.map((o) => Number(String(o.id).replace(/\D/g, "")) || 0)) + 1);

  async function enregistrer(ev) {
    ev.preventDefault();
    setEnvoi(true); setErreur(null);
    const corps = { ...e, date_reevaluation: e.date_reevaluation || null,
      option_choisie: e.option_choisie || null,
      previsions: e.previsions.map((p) => ({ ...p, echeance: p.echeance || null })) };
    try {
      const r = id ? await api.put(`/api/journal/${id}`, corps) : await api.post("/api/journal", corps);
      naviguer(`journal/${r.id}`);
    } catch (err) { setErreur(err); setEnvoi(false); }
  }
  const pret = e.titre.trim() && e.decision.trim() && e.date;
  return html`<form class="journal-formulaire" onSubmit=${enregistrer}>
    <section class="dl-panneau"><h2>1. La situation</h2>
      <div class="journal-ligne">
        <div class="dossiers-champ journal-large"><label for="j-titre">Titre court</label>
          <input class="dl-saisie" id="j-titre" value=${e.titre} maxlength="300" onInput=${(x) => maj("titre")(x.target.value)} placeholder="Ex. : accepter la mission longue" /></div>
        <div class="dossiers-champ"><label for="j-date">Date de la décision</label>
          <input class="dl-saisie" id="j-date" type="date" value=${e.date} onInput=${(x) => maj("date")(x.target.value)} /></div>
      </div>
      <${Zone} id="j-sit" libelle="Situation" valeur=${e.situation} surChangement=${maj("situation")} aide="Le contexte, tel que vous le voyez aujourd'hui." />
      <${Zone} id="j-info" libelle="Informations disponibles (une par ligne)" valeur=${enTexte(e.informations)}
        surChangement=${(v) => maj("informations")(enListe(v))} aide="Ce que vous savez au moment de décider. C'est ce qui servira à juger la décision plus tard." />
      <div class="dossiers-champ"><span class="journal-libelle">Hypothèses</span>
        ${e.hypotheses.map((h, i) => html`<div class="journal-ligne journal-item" key=${i}>
          <input aria-label=${"Hypothèse " + (i + 1)} class="dl-saisie journal-large" value=${h.texte} onInput=${(x) => majListe("hypotheses", i, "texte")(x.target.value)} />
          <select class="dl-saisie" aria-label="Statut" value=${h.statut} onChange=${(x) => majListe("hypotheses", i, "statut")(x.target.value)}>
            ${STATUTS.map(([v, l]) => html`<option value=${v}>${l}</option>`)}</select>
          <button type="button" class="dossiers-lien-bouton" onClick=${() => retirer("hypotheses", i)}>retirer</button></div>`)}
        <button type="button" class="dossiers-lien-bouton" onClick=${() => maj("hypotheses")([...e.hypotheses, { texte: "", statut: "hypothese" }])}>+ ajouter une hypothèse</button>
      </div>
    </section>

    <section class="dl-panneau"><h2>2. Les options et la décision</h2>
      <div class="dossiers-champ"><span class="journal-libelle">Options considérées (dans l'ordre où elles vous viennent)</span>
        ${e.options.map((o, i) => html`<div class="journal-ligne journal-item" key=${o.id}>
          <input type="radio" name="choisie" aria-label="Option retenue" checked=${e.option_choisie === o.id} onChange=${() => maj("option_choisie")(o.id)} />
          <input aria-label=${"Option " + (i + 1)} class="dl-saisie journal-large" value=${o.libelle} onInput=${(x) => majListe("options", i, "libelle")(x.target.value)} />
          <button type="button" class="dossiers-lien-bouton" onClick=${() => { retirer("options", i); if (e.option_choisie === o.id) maj("option_choisie")(null); }}>retirer</button></div>`)}
        <button type="button" class="dossiers-lien-bouton" onClick=${() => maj("options")([...e.options, { id: prochainId(e.options, "o"), libelle: "", description: "" }])}>+ ajouter une option</button>
        ${e.options.length > 0 && html`<small class="dossiers-aide">Le bouton rond indique l'option retenue.</small>`}
      </div>
      <${Zone} id="j-dec" libelle="Décision prise" valeur=${e.decision} surChangement=${maj("decision")} lignes="2" />
      <${Zone} id="j-rais" libelle="Raisons (une par ligne)" valeur=${enTexte(e.raisons)} surChangement=${(v) => maj("raisons")(enListe(v))} />
      <fieldset class="dossiers-champ journal-radios"><legend>Niveau de confiance dans la décision</legend>
        ${Object.keys(CONFIANCE).map((c) => html`<label><input type="radio" name="confiance" checked=${e.confiance === c} onChange=${() => maj("confiance")(c)} /> ${c}</label>`)}
      </fieldset>
    </section>

    <section class="dl-panneau"><h2>3. Ce que vous anticipez</h2>
      <${Zone} id="j-ant" libelle="Résultats anticipés" valeur=${e.resultats_anticipes} surChangement=${maj("resultats_anticipes")} lignes="2" />
      <div class="dossiers-champ"><span class="journal-libelle">Prévisions chiffrées</span>
        <p class="dossiers-aide">Formulez des événements vérifiables, qui seront clairement survenus ou non à une date donnée. Ce sont elles qui nourrissent la calibration.</p>
        ${e.previsions.map((p, i) => html`<div class="journal-prevision" key=${p.id}>
          <span class="journal-p">P(</span>
          <input aria-label="Événement" class="dl-saisie journal-large" value=${p.evenement} placeholder="la mission est prolongée" onInput=${(x) => majListe("previsions", i, "evenement")(x.target.value)} />
          <span class="journal-p">) =</span>
          <input aria-label="Probabilité en pour cent" type="number" min="0" max="100" step="1" class="dl-saisie journal-pc" value=${Math.round(p.probabilite * 100)}
            onInput=${(x) => majListe("previsions", i, "probabilite")(Math.min(100, Math.max(0, Number(x.target.value) || 0)) / 100)} />
          <span class="journal-p">% d'ici le</span>
          <input class="dl-saisie" aria-label="Échéance" type="date" value=${p.echeance || ""} onInput=${(x) => majListe("previsions", i, "echeance")(x.target.value)} />
          <button type="button" class="dossiers-lien-bouton" onClick=${() => retirer("previsions", i)}>retirer</button>
        </div>`)}
        <button type="button" class="dossiers-lien-bouton" onClick=${() => maj("previsions")([...e.previsions, { id: prochainId(e.previsions, "p"), evenement: "", probabilite: 0.5, echeance: "", issue: null, note: "" }])}>+ ajouter une prévision</button>
      </div>
      <${Zone} id="j-risk" libelle="Risques identifiés (un par ligne)" valeur=${enTexte(e.risques)} surChangement=${(v) => maj("risques")(enListe(v))} />
      <div class="dossiers-champ"><label for="j-reev">Date de réévaluation</label>
        <input class="dl-saisie" id="j-reev" type="date" value=${e.date_reevaluation || ""} onInput=${(x) => maj("date_reevaluation")(x.target.value)} />
        <small class="dossiers-aide">Le moment où vous reviendrez comparer la prévision et la réalité.</small></div>
    </section>
    <div class="dossiers-actions">
      <button class="dl-bouton" disabled=${!pret || envoi}>${id ? "Enregistrer les modifications" : "Consigner la décision"}</button>
      <a href=${id ? `#/journal/${id}` : "#/journal"}>annuler</a>
      ${!pret && html`<span class="dossiers-aide">Titre, date et décision sont nécessaires.</span>`}
    </div>
    <${Erreur} erreur=${erreur} />
    <p class="dossiers-aide">Tout reste sur cette machine. Chaque modification conserve la version précédente.</p>
  </form>`;
}

// ---------------------------------------------------------------- entrée
function Liste2({ titre, items }) {
  if (!items || !items.length) return null;
  return html`<div class="journal-bloc"><h3>${titre}</h3><ul>${items.map((x) => html`<li>${typeof x === "string" ? x : x.texte}
    ${x.statut && html` <span class=${"dossiers-etiquette journal-st-" + x.statut}>${Object.fromEntries(STATUTS)[x.statut]}</span>`}</li>`)}</ul></div>`;
}

function Resultat({ e, api, surMaj }) {
  const c = e.contenu;
  const [obs, setObs] = useState({ date: aujourdhui(), description: "", ecart: "",
    issues: Object.fromEntries(c.previsions.map((p) => [p.id, p.issue])) });
  const [erreur, setErreur] = useState(null);
  async function envoyer(ev) {
    ev.preventDefault();
    try { surMaj(await api.post(`/api/journal/${e.id}/resultat`, obs)); } catch (err) { setErreur(err); }
  }
  return html`<form class="dl-panneau" onSubmit=${envoyer} aria-labelledby="journal-obs">
    <h2 id="journal-obs">Documenter le résultat observé</h2>
    <p class="dossiers-aide">Décrivez ce qui s'est passé, puis indiquez pour chaque prévision si l'événement est survenu.</p>
    <div class="dossiers-champ"><label for="o-date">Date de l'observation</label>
      <input class="dl-saisie" id="o-date" type="date" value=${obs.date} onInput=${(x) => setObs({ ...obs, date: x.target.value })} /></div>
    <${Zone} id="o-desc" libelle="Ce qui s'est réellement passé" valeur=${obs.description} surChangement=${(v) => setObs({ ...obs, description: v })} />
    <${Zone} id="o-ecart" libelle="Écart avec ce qui était anticipé" valeur=${obs.ecart} surChangement=${(v) => setObs({ ...obs, ecart: v })} lignes="2" />
    ${c.previsions.length > 0 && html`<table class="journal-table"><thead><tr><th>Prévision</th><th>Probabilité</th><th>Issue</th></tr></thead>
      <tbody>${c.previsions.map((p) => html`<tr><td>${p.evenement}${p.echeance && html` <span class="dossiers-aide">(d'ici le ${dateCourte(p.echeance)})</span>`}</td><td class="chiffre">${pc(p.probabilite)}</td>
        <td class="journal-nowrap"><fieldset class="journal-radios journal-compact"><legend class="journal-invisible">Issue de « ${p.evenement} »</legend>
          ${[[true, "survenu"], [false, "non survenu"], [null, "indéterminé"]].map(([v, l]) => html`<label>
            <input type="radio" name=${"i-" + p.id} checked=${obs.issues[p.id] === v} onChange=${() => setObs({ ...obs, issues: { ...obs.issues, [p.id]: v } })} /> ${l}</label>`)}
        </fieldset></td></tr>`)}</tbody></table>`}
    <div class="dossiers-actions"><button class="dl-bouton" disabled=${!obs.description.trim() || !obs.date}>Enregistrer le résultat</button></div>
    <${Erreur} erreur=${erreur} />
  </form>`;
}

function Comparaison({ e }) {
  const c = e.contenu, comp = e.comparaison;
  return html`<section class="dl-panneau" aria-labelledby="journal-comp">
    <h2 id="journal-comp">Prévision et réalité</h2>
    <div class="journal-deux">
      <div><h3>Anticipé le ${dateCourte(c.date)}</h3><p class="prose">${c.resultats_anticipes || html`<span class="dossiers-aide">non renseigné</span>`}</p></div>
      <div><h3>Observé le ${dateCourte(c.resultat.date)}</h3><p class="prose">${c.resultat.description}</p>
        ${c.resultat.ecart && html`<p class="dossiers-note"><strong>Écart :</strong> ${c.resultat.ecart}</p>`}</div>
    </div>
    ${comp.previsions.length > 0 && html`<table class="journal-table">
      <thead><tr><th>Prévision</th><th>Probabilité annoncée</th><th>Issue</th><th title="(probabilité − issue)², 0 = parfait, 1 = pire">Écart quadratique</th></tr></thead>
      <tbody>${comp.previsions.map((p) => html`<tr><td>${p.evenement}</td><td class="chiffre">${pc(p.probabilite)}</td>
        <td>${p.issue === true ? "survenu" : p.issue === false ? "non survenu" : html`<span class="dossiers-aide">indéterminé</span>`}</td>
        <td class="chiffre">${nb(p.ecart_brier, 2)}</td></tr>`)}</tbody></table>
      ${comp.brier_entree != null && html`<p class="dossiers-note">Score de Brier de cette entrée : <strong>${nb(comp.brier_entree)}</strong>${" "}
        (0 = parfait ; 0,25 = répondre toujours 50 %). ${comp.avertissement}</p>`}`}
  </section>`;
}

function Diagnostic({ e, api, surMaj }) {
  const c = e.contenu;
  const [q, setQ] = useState(null);
  const [rep, setRep] = useState(c.diagnostic?.reponses || {});
  const [fausses, setFausses] = useState(c.diagnostic?.hypotheses_fausses || []);
  const [retenues, setRetenues] = useState(c.diagnostic?.categories_retenues || []);
  const [lecon, setLecon] = useState(c.diagnostic?.lecon || "");
  const [pistes, setPistes] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [ok, setOk] = useState(false);
  useEffect(() => { api.get("/api/journal/diagnostic/questions").then(setQ, setErreur); }, []);
  useEffect(() => { api.post("/api/journal/diagnostic", { reponses: rep }).then(setPistes, setErreur); }, [JSON.stringify(rep)]);
  if (!q) return null;
  async function enregistrer() {
    try {
      const r = await api.put(`/api/journal/${e.id}/diagnostic`, { reponses: rep, hypotheses_fausses: fausses, categories_retenues: retenues, lecon });
      surMaj(r); setOk(true);
    } catch (err) { setErreur(err); }
  }
  const basculer = (l, set, v) => set(l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  return html`<section class="dl-panneau journal-diagnostic" aria-labelledby="journal-diag">
    <h2 id="journal-diag">Diagnostic rétrospectif</h2>
    <p class="dossiers-aide">Répondez en vous replaçant au moment de la décision. Les pistes qui en découlent suivent des règles affichées ; c'est vous qui retenez, ou non, une conclusion.</p>
    <ol class="journal-questions">${q.questions.map((qq, i) => html`<li key=${qq.id}>
      <fieldset class="journal-radios"><legend><span class="journal-num">${i + 1}.</span> ${qq.texte}</legend>
        ${qq.aide && html`<small class="dossiers-aide">${qq.aide}</small>`}
        <div>${qq.options.map((o) => html`<label><input type="radio" name=${"q-" + qq.id} checked=${rep[qq.id] === o.id}
          onChange=${() => { setRep({ ...rep, [qq.id]: o.id }); setOk(false); }} /> ${o.libelle}</label>`)}</div>
        ${qq.precision === "hypotheses" && rep[qq.id] === "oui" && c.hypotheses.length > 0 && html`<div class="journal-precision">
          <span class="dossiers-aide">Laquelle ou lesquelles ?</span>
          ${c.hypotheses.map((h, i) => html`<label><input type="checkbox" checked=${fausses.includes(i)} onChange=${() => basculer(fausses, setFausses, i)} /> ${h.texte}</label>`)}
        </div>`}
      </fieldset></li>`)}</ol>
    ${pistes && html`<div class="journal-pistes" aria-live="polite">
      <h3>Pistes qui découlent de vos réponses</h3>
      ${pistes.pistes.length === 0 && html`<p class="dossiers-aide">Aucune piste ne ressort pour l'instant.</p>`}
      <ul>${pistes.pistes.map((p) => html`<li><strong>${p.libelle}</strong> — <span class="dossiers-aide">règle : ${p.condition}.</span><br />${p.explication}</li>`)}</ul>
      ${pistes.a_explorer.length > 0 && html`<p class="dossiers-aide">À explorer (réponse incertaine) : ${pistes.a_explorer.join(", ")}.</p>`}
      ${pistes.alertes.map((a) => html`<p class="journal-alerte">${a}</p>`)}
      <p class="dossiers-aide">${pistes.rappel}</p>
    </div>`}
    <fieldset class="dossiers-champ journal-cases"><legend>Votre conclusion : catégories que vous retenez</legend>
      ${Object.entries(q.categories).map(([k, l]) => html`<label><input type="checkbox" checked=${retenues.includes(k)} onChange=${() => { basculer(retenues, setRetenues, k); setOk(false); }} /> ${l}</label>`)}
    </fieldset>
    <${Zone} id="d-lecon" libelle="Leçon à retenir" valeur=${lecon} surChangement=${(v) => { setLecon(v); setOk(false); }} lignes="2" />
    <details class="journal-regles"><summary>Toutes les règles du questionnaire</summary>
      <ul>${q.regles.map((r) => html`<li><strong>${r.libelle}</strong> si ${r.condition}.</li>`)}</ul></details>
    <div class="dossiers-actions"><button class="dl-bouton" onClick=${enregistrer}>Enregistrer le diagnostic</button>
      ${ok && html`<span class="dossiers-note">Enregistré.</span>`}</div>
    <${Erreur} erreur=${erreur} />
  </section>`;
}

function Entree({ id, api, naviguer }) {
  const [e, setE] = useState(null);
  const [erreur, setErreur] = useState(null);
  useEffect(() => { api.get(`/api/journal/${id}`).then(setE, setErreur); }, [id]);
  if (erreur && !e) return html`<main class="dl-page journal-page"><a href="#/journal">← Journal</a><${Erreur} erreur=${erreur} /></main>`;
  if (!e) return html`<main class="dl-page journal-page"><p class="dossiers-aide">Chargement…</p></main>`;
  const c = e.contenu;
  const choisie = c.options.find((o) => o.id === c.option_choisie);
  return html`<main class="dl-page journal-page">
    <nav class="dossiers-fil">${c.dossier ? html`<a href=${`#/dossiers/${c.dossier}`}>← Retour au dossier</a> · <a href="#/journal">Journal</a>` : html`<a href="#/journal">← Journal</a>`}</nav>
    <header class="dl-entete"><div>
      <p class="surtitre">Décision du ${dateCourte(c.date)} <${Etiquette} fictif=${c.fictif} /> <span class=${"journal-etat journal-etat-" + e.etat}>${ETATS[e.etat]}</span></p>
      <h1>${c.titre}</h1>
      <p class="chapeau">${c.decision}</p>
      <p class="dossiers-aide">Confiance : ${c.confiance}${c.date_reevaluation ? ` · réévaluation prévue le ${dateCourte(c.date_reevaluation)}` : ""} · révision ${e.revision} ·${" "}<a href=${`#/journal/${id}/modifier`}>modifier</a></p>
    </div></header>
    <section class="dl-panneau journal-fiche" aria-label="Décision telle que consignée">
      ${c.situation && html`<div class="journal-bloc"><h3>Situation</h3><p class="prose">${c.situation}</p></div>`}
      <div class="journal-colonnes">
        <${Liste2} titre="Informations disponibles" items=${c.informations} />
        <${Liste2} titre="Hypothèses" items=${c.hypotheses} />
        ${c.options.length > 0 && html`<div class="journal-bloc"><h3>Options considérées</h3><ul>${c.options.map((o) => html`<li>${o.libelle}${o.id === c.option_choisie ? html` <strong>(retenue)</strong>` : ""}</li>`)}</ul></div>`}
        <${Liste2} titre="Raisons" items=${c.raisons} />
        <${Liste2} titre="Risques identifiés" items=${c.risques} />
      </div>
      ${!c.resultat && c.previsions.length > 0 && html`<div class="journal-bloc"><h3>Prévisions</h3><ul>${c.previsions.map((p) => html`<li>
        P(${p.evenement}) = <strong>${pc(p.probabilite)}</strong>${p.echeance ? ` d'ici le ${dateCourte(p.echeance)}` : ""}</li>`)}</ul></div>`}
      ${!c.resultat && c.resultats_anticipes && html`<div class="journal-bloc"><h3>Résultats anticipés</h3><p class="prose">${c.resultats_anticipes}</p></div>`}
    </section>
    ${c.resultat ? html`<${Comparaison} e=${e} /><${Diagnostic} e=${e} api=${api} surMaj=${setE} />`
                 : html`<${Resultat} e=${e} api=${api} surMaj=${setE} />`}
  </main>`;
}

function Modifier({ id, api, naviguer }) {
  const [e, setE] = useState(null);
  const [erreur, setErreur] = useState(null);
  useEffect(() => { api.get(`/api/journal/${id}`).then(setE, setErreur); }, [id]);
  if (!e) return html`<main class="dl-page journal-page"><${Erreur} erreur=${erreur} /></main>`;
  return html`<main class="dl-page journal-page">
    <nav class="dossiers-fil"><a href=${`#/journal/${id}`}>← ${e.contenu.titre}</a></nav>
    <header class="dl-entete"><div><p class="surtitre">Modifier</p><h1>${e.contenu.titre}</h1>
      <p class="dossiers-aide">La version actuelle sera conservée dans l'historique : ce qui a été écrit au moment de la décision reste consultable.</p></div></header>
    <${Formulaire} api=${api} naviguer=${naviguer} initial=${{ ...vide(), ...e.contenu, date_reevaluation: e.contenu.date_reevaluation || "" }} id=${id} />
  </main>`;
}

// ---------------------------------------------------------------- calibration
export function Diagramme({ points, min = 0 }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current, d3 = window.d3;
    if (!el || !d3) return;
    el.innerHTML = "";
    const L = 420, H = 420, m = { h: 16, d: 16, b: 48, g: 56 };
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${L} ${H}`).attr("role", "img")
      .attr("aria-label", "Courbe de calibration : fréquence observée selon la probabilité annoncée, avec intervalles de Wilson à 95 %");
    const x = d3.scaleLinear([min, 1], [m.g, L - m.d]), y = d3.scaleLinear([0, 1], [H - m.b, m.h]);
    const fmt = (v) => `${Math.round(v * 100)} %`;
    svg.append("g").attr("class", "journal-axe").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat(fmt));
    svg.append("g").attr("class", "journal-axe").attr("transform", `translate(${m.g},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(fmt));
    svg.append("text").attr("class", "journal-titre-axe").attr("x", (L + m.g) / 2).attr("y", H - 10).attr("text-anchor", "middle").text("probabilité annoncée");
    svg.append("text").attr("class", "journal-titre-axe").attr("transform", `translate(14,${(H - m.b) / 2}) rotate(-90)`).attr("text-anchor", "middle").text("fréquence observée");
    svg.append("line").attr("class", "journal-diagonale").attr("x1", x(min)).attr("y1", y(min)).attr("x2", x(1)).attr("y2", y(1));
    svg.append("text").attr("class", "journal-aide-svg").attr("x", x(min + 0.04)).attr("y", y(min + 0.04) - 6).attr("transform", `rotate(${-Math.atan2(y(min) - y(1), x(1) - x(min)) * 180 / Math.PI} ${x(min + 0.04)} ${y(min + 0.04) - 6})`).text("calibration parfaite");
    const r = d3.scaleSqrt([0, d3.max(points, (p) => p.n) || 1], [3, 11]);
    const g = svg.selectAll("g.journal-point").data(points).join("g").attr("class", "journal-point");
    g.append("line").attr("class", "journal-ic").attr("x1", (p) => x(p.prevision_moyenne)).attr("x2", (p) => x(p.prevision_moyenne))
      .attr("y1", (p) => y(p.ic_bas)).attr("y2", (p) => y(p.ic_haut));
    g.append("circle").attr("cx", (p) => x(p.prevision_moyenne)).attr("cy", (p) => y(p.frequence)).attr("r", (p) => r(p.n))
      .append("title").text((p) => `${fmt(p.de)}–${fmt(p.a)} : ${p.n} prévision(s), annoncé en moyenne ${fmt(p.prevision_moyenne)}, observé ${fmt(p.frequence)} (IC 95 % : ${fmt(p.ic_bas)}–${fmt(p.ic_haut)})`);
    g.attr("tabindex", 0);
  }, [points, min]);
  return html`<div class="journal-diagramme" ref=${ref}></div>`;
}

function Calibration({ api }) {
  const [fictifs, setFictifs] = useState(true);
  const [env, setEnv] = useState(null);
  const [erreur, setErreur] = useState(null);
  useEffect(() => { api.get(`/api/journal/calibration?inclure_fictifs=${fictifs}`).then(setEnv, setErreur); }, [fictifs]);
  const r = env?.resultat;
  return html`<main class="dl-page journal-page">
    <nav class="dossiers-fil"><a href="#/journal">← Journal</a></nav>
    <header class="dl-entete"><div><p class="surtitre">Calibration</p>
      <h1>Vos « 70 % » se réalisent-ils 7 fois sur 10 ?</h1>
      <p class="chapeau">Être bien calibré, c'est annoncer des probabilités qui correspondent, à la longue, aux fréquences observées. Cela ne se mesure qu'avec beaucoup de prévisions résolues.</p>
      <label class="journal-case"><input type="checkbox" checked=${fictifs} onChange=${() => setFictifs(!fictifs)} /> inclure les exemples fictifs</label>
    </div></header>
    <${Erreur} erreur=${erreur} />
    <${Note} type="info">Pas encore assez de décisions résolues ? Les <a href="#/journal/exercices">exercices de calibration</a> donnent en quelques minutes des dizaines de réponses corrigées ; leurs scores restent séparés de ceux-ci.</${Note}>
    ${env && html`${env.avertissements.map((a) => html`<p class="journal-alerte">${a}</p>`)}
    ${r.n > 0 && html`<div class="dossiers-grille">
      <section class="dl-panneau" aria-labelledby="journal-courbe"><h2 id="journal-courbe">Courbe de calibration</h2>
        ${r.courbe ? html`<${Diagramme} points=${r.courbe} />
          <details class="journal-valeurs"><summary>Valeurs de la courbe</summary>
            <table class="journal-table"><thead><tr><th>Intervalle</th><th>Prévisions</th><th>Annoncé (moyenne)</th><th>Observé</th><th>Intervalle à 95 %</th></tr></thead>
            <tbody>${r.courbe.map((p) => html`<tr><td class="chiffre">${pc(p.de)}–${pc(p.a)}</td><td class="chiffre">${p.n}</td>
              <td class="chiffre">${pc(p.prevision_moyenne)}</td><td class="chiffre">${pc(p.frequence)}</td>
              <td class="chiffre">${pc(p.ic_bas)} à ${pc(p.ic_haut)}</td></tr>`)}</tbody></table></details>
          <p class="dossiers-aide">La taille d'un point croît avec le nombre de prévisions ; survolez-le pour le détail. Chaque point regroupe les prévisions d'un intervalle de 10 points de pourcentage. Le trait vertical est l'intervalle de Wilson à 95 % : tant qu'il croise la diagonale, l'écart peut tenir au hasard.</p>`
          : html`<p class="dossiers-aide">La courbe apparaîtra à partir de ${r.minimum_courbe} prévisions résolues (actuellement ${r.n}).</p>`}
      </section>
      <aside class="dl-panneau" aria-labelledby="journal-scores"><h2 id="journal-scores">Scores</h2>
        <dl class="journal-scores">
          <dt>Prévisions résolues</dt><dd class="chiffre">${r.n}</dd>
          <dt>Score de Brier</dt><dd class="chiffre">${nb(r.brier)}</dd><dd class="journal-sous">0 parfait · 0,25 = toujours 50 %</dd>
          <dt>Probabilité moyenne annoncée</dt><dd class="chiffre">${pc(r.calibration_globale.probabilite_moyenne)}</dd>
          <dt>Fréquence observée</dt><dd class="chiffre">${pc(r.calibration_globale.frequence_observee)}</dd><dd class="journal-sous">intervalle à 95 % : ${pc(r.calibration_globale.ic_frequence[0])} à ${pc(r.calibration_globale.ic_frequence[1])}</dd>
        </dl>
        <h3>Décomposition de Murphy</h3>
        <dl class="journal-scores">
          <dt>Fiabilité <small class="dossiers-aide">(écart à la diagonale ; plus petit = mieux)</small></dt><dd class="chiffre">${nb(r.decomposition.fiabilite)}</dd>
          <dt>Résolution <small class="dossiers-aide">(capacité à distinguer ; plus grand = mieux)</small></dt><dd class="chiffre">${nb(r.decomposition.resolution)}</dd>
          <dt>Incertitude <small class="dossiers-aide">(difficulté propre aux événements)</small></dt><dd class="chiffre">${nb(r.decomposition.incertitude)}</dd>
        </dl>
        <p class="dossiers-aide">Brier = fiabilité − résolution + incertitude (${r.decomposition.classes} valeurs de probabilité distinctes).</p>
      </aside></div>`}
    <details class="dl-panneau"><summary>Hypothèses et limites du calcul</summary>
      <h3>Hypothèses</h3><ul>${env.hypotheses.map((h) => html`<li>${h}</li>`)}</ul>
      <h3>Limites</h3><ul>${env.limites.map((h) => html`<li>${h}</li>`)}</ul></details>`}
  </main>`;
}

// ---------------------------------------------------------------- montage
export function monter(racine, ctx) {
  const { api, naviguer, route } = ctx;
  const [a, b] = route.segments;
  let vue;
  if (!a) vue = html`<${Liste} api=${api} route=${route} />`;
  else if (a === "nouvelle") vue = html`<main class="dl-page journal-page"><nav class="dossiers-fil">${route.requete.get("dossier")
        ? html`<a href=${`#/dossiers/${route.requete.get("dossier")}`}>← Retour au dossier</a> · <a href="#/journal">Journal</a>` : html`<a href="#/journal">← Journal</a>`}</nav>
      <header class="dl-entete"><div><p class="surtitre">Nouvelle entrée</p><h1>Consigner une décision</h1>
      <p class="chapeau">Écrivez ce que vous savez et pensez <em>maintenant</em>. Plus tard, vous comparerez avec ce qui s'est réellement passé.</p></div></header>
      <${Formulaire} api=${api} naviguer=${naviguer} initial=${vide(route.requete.get("dossier"))} /></main>`;
  else if (a === "calibration") vue = html`<${Calibration} api=${api} />`;
  else if (a === "exercices") vue = html`<${Exercices} api=${api} />`;
  else if (b === "modifier") vue = html`<${Modifier} id=${a} api=${api} naviguer=${naviguer} />`;
  else vue = html`<${Entree} id=${a} api=${api} naviguer=${naviguer} />`;
  render(vue, racine);
  return () => render(null, racine);
}
