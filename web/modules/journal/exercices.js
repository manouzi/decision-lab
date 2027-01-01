// Exercices de calibration : questions à réponse connue, corrigées par le serveur.
// Leurs scores restent séparés de ceux des décisions réelles (page et route distinctes).
import { useEffect, useState } from "preact/hooks";
import { Note } from "@ui/composants.js";
import { html, Erreur } from "@modules/dossiers/commun.js";
import { Diagramme, pc, nb } from "./module.js";

const CONFIANCES = [0.5, 0.6, 0.7, 0.8, 0.9, 1];
const SERIES = [["tous", "Série mixte de 10 questions"], ["binaire", "Vrai ou faux seulement"], ["intervalle", "Intervalles seulement"]];
const VERDICTS = {
  trop_etroits: "Vos intervalles sont trop étroits : ils contiennent la vraie valeur nettement moins de 8 fois sur 10. C'est l'excès de précision, le défaut le plus répandu : élargissez-les.",
  trop_larges: "Vos intervalles sont trop larges : ils contiennent la vraie valeur nettement plus de 8 fois sur 10. Vous pouvez les resserrer.",
  compatibles: "Vos intervalles sont compatibles avec le niveau de 80 % annoncé, compte tenu du hasard.",
};

const nombre = (x) => (x == null ? "—" : Number(x).toLocaleString("fr-FR", { maximumFractionDigits: 10 }));
function lireNombre(t) {
  const s = String(t ?? "").replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
  if (!s || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  return Number(s);
}

function Bilan({ api, version, surEffacer }) {
  const [env, setEnv] = useState(null);
  const [erreur, setErreur] = useState(null);
  useEffect(() => { api.get("/api/journal/exercices/bilan").then(setEnv, setErreur); }, [version]);
  if (erreur) return html`<${Erreur} erreur=${erreur} />`;
  if (!env) return null;
  const r = env.resultat, i = r.intervalles;
  if (!r.series.length) return html`<p class="dossiers-aide">Aucune série pour l'instant. Une série de dix questions prend environ cinq minutes.</p>`;
  async function effacer() {
    if (!window.confirm(`Effacer vos ${r.series.length} série(s) d'exercices ? Elles restent archivées dans l'historique de la base.`)) return;
    try { await api.del("/api/journal/exercices?confirmer=true"); surEffacer(); } catch (e) { setErreur(e); }
  }
  return html`<section aria-labelledby="journal-bilan-ex">
    <h2 id="journal-bilan-ex">Votre bilan d'entraînement</h2>
    ${env.avertissements.map((a) => html`<p class="journal-alerte">${a}</p>`)}
    <div class="dossiers-grille">
      <section class="dl-panneau" aria-labelledby="journal-ex-vf"><h3 id="journal-ex-vf">Vrai ou faux</h3>
        ${r.n === 0 ? html`<p class="dossiers-aide">Pas encore de réponse.</p>` : html`
        <dl class="journal-scores">
          <dt>Réponses</dt><dd class="chiffre">${r.n}</dd>
          <dt>Confiance moyenne</dt><dd class="chiffre">${pc(r.confiance_moyenne)}</dd>
          <dt>Réponses justes</dt><dd class="chiffre">${pc(r.taux_de_reussite)}</dd><dd class="journal-sous">intervalle à 95 % : ${pc(r.ic_taux_de_reussite[0])} à ${pc(r.ic_taux_de_reussite[1])}</dd>
          <dt>Excès de confiance</dt><dd class="chiffre">${r.exces_de_confiance > 0 ? "+" : ""}${Math.round(r.exces_de_confiance * 100)} points</dd><dd class="journal-sous">confiance moyenne moins taux de réponses justes</dd>
          <dt>Score de Brier</dt><dd class="chiffre">${nb(r.brier)}</dd><dd class="journal-sous">0 parfait · 0,25 = toujours « 50 % »</dd>
        </dl>
        ${r.courbe ? html`<${Diagramme} points=${r.courbe} min=${0.5} />
          <p class="dossiers-aide">Chaque point regroupe une tranche de confiance de 10 points (la dernière réunit 90 % et 100 %) ; sa taille croît avec le nombre de réponses. Trait vertical : intervalle de Wilson à 95 %.</p>`
          : html`<p class="dossiers-aide">La courbe de calibration apparaîtra à partir de ${r.minimum_courbe} réponses (actuellement ${r.n}).</p>`}`}
      </section>
      <aside class="dl-panneau" aria-labelledby="journal-ex-int"><h3 id="journal-ex-int">Intervalles à 80 %</h3>
        ${i.n === 0 ? html`<p class="dossiers-aide">Pas encore de réponse.</p>` : html`
        <dl class="journal-scores">
          <dt>Intervalles donnés</dt><dd class="chiffre">${i.n}</dd>
          <dt>Contenant la vraie valeur</dt><dd class="chiffre">${i.contenant_la_valeur} (${pc(i.taux)})</dd><dd class="journal-sous">cible : 80 % · intervalle à 95 % : ${pc(i.ic[0])} à ${pc(i.ic[1])}</dd>
        </dl>
        <p class="prose">${i.verdict ? VERDICTS[i.verdict] : `Verdict à partir de ${i.minimum} intervalles.`}</p>`}
      </aside>
    </div>
    <details class="dl-panneau"><summary>Séries passées, hypothèses et limites</summary>
      <table class="journal-table"><thead><tr><th>Date</th><th>Questions</th><th>Justes</th></tr></thead>
        <tbody>${r.series.map((s) => html`<tr><td class="chiffre">${(s.date || "").replace("T", " ").slice(0, 16)}</td><td class="chiffre">${s.n}</td><td class="chiffre">${s.justes}</td></tr>`)}</tbody></table>
      <p class="meta">${r.questions_vues} question(s) vue(s) sur ${r.questions_disponibles}.</p>
      <h4>Hypothèses</h4><ul>${env.hypotheses.map((h) => html`<li>${h}</li>`)}</ul>
      <h4>Limites</h4><ul>${env.limites.map((h) => html`<li>${h}</li>`)}</ul>
      <button class="dossiers-lien-bouton" onClick=${effacer}>effacer mes séries d'exercices</button>
    </details>
  </section>`;
}

function Question({ q, rang, total, surReponse, surAbandon }) {
  const [choix, setChoix] = useState(null);
  const [confiance, setConfiance] = useState(null);
  const [bas, setBas] = useState("");
  const [haut, setHaut] = useState("");
  const b = lireNombre(bas), h = lireNombre(haut);
  const incoherent = b != null && h != null && b > h;
  const pret = q.type === "binaire" ? choix != null && confiance != null : b != null && h != null && !incoherent;
  function valider(ev) {
    ev.preventDefault();
    if (!pret) return;
    surReponse(q.type === "binaire" ? { question: q.id, choix, confiance } : { question: q.id, bas: b, haut: h });
  }
  return html`<form class="dl-panneau journal-exercice" onSubmit=${valider}>
    <p class="meta">Question ${rang} sur ${total} · ${q.domaine}${q.deja_vue ? " · déjà vue (la mesure en est moins fiable)" : ""}</p>
    <p class="journal-enonce">${q.enonce}</p>
    ${q.type === "binaire" ? html`
      <fieldset class="journal-choix"><legend>Votre réponse</legend>
        ${[[true, "Vrai"], [false, "Faux"]].map(([v, l]) => html`<label class=${"journal-pastille" + (choix === v ? " journal-pastille--active" : "")}>
          <input type="radio" name="choix" checked=${choix === v} onChange=${() => setChoix(v)} /> ${l}</label>`)}
      </fieldset>
      <fieldset class="journal-choix"><legend>Votre confiance dans cette réponse</legend>
        ${CONFIANCES.map((c) => html`<label class=${"journal-pastille chiffre" + (confiance === c ? " journal-pastille--active" : "")}>
          <input type="radio" name="confiance" checked=${confiance === c} onChange=${() => setConfiance(c)} /> ${pc(c)}</label>`)}
        <p class="dossiers-aide">50 % : vous répondez au hasard. 100 % : vous êtes certain.</p>
      </fieldset>` : html`
      <p class="dossiers-aide">Donnez deux bornes telles que la vraie valeur ait, selon vous, <strong>80 % de chances</strong> d'être entre les deux : vous devriez vous tromper environ une fois sur cinq.</p>
      <div class="journal-bornes">
        <label>Borne basse <input class="dl-saisie chiffre" inputmode="decimal" value=${bas} onInput=${(e) => setBas(e.target.value)} /></label>
        <label>Borne haute <input class="dl-saisie chiffre" inputmode="decimal" value=${haut} onInput=${(e) => setHaut(e.target.value)} /></label>
        <span class="meta">${q.unite}</span>
      </div>
      ${(bas && b == null) || (haut && h == null) ? html`<p class="journal-alerte">Saisissez un nombre (virgule ou point acceptés).</p>` : null}
      ${incoherent ? html`<p class="journal-alerte">La borne basse dépasse la borne haute.</p>` : null}`}
    <div class="dossiers-actions">
      <button class="dl-bouton" type="submit" disabled=${!pret}>${rang === total ? "Voir la correction" : "Question suivante"}</button>
      <button class="dossiers-lien-bouton" type="button" onClick=${surAbandon}>abandonner la série</button>
    </div>
  </form>`;
}

function Correction({ res, surSuite }) {
  const s = res.resume;
  return html`<section aria-labelledby="journal-corr">
    <h2 id="journal-corr">Correction : ${s.justes} sur ${s.n}</h2>
    ${s.confiance_moyenne != null && html`<p class="prose">Vrai ou faux : confiance moyenne ${pc(s.confiance_moyenne)}, réponses justes ${pc(s.taux_binaires)}.
      ${s.confiance_moyenne - s.taux_binaires > 0.1 ? " Sur cette série, votre confiance dépasse votre taux de réussite." : ""}</p>`}
    ${s.intervalles.n > 0 && html`<p class="prose">Intervalles : ${s.intervalles.contenant_la_valeur} sur ${s.intervalles.n} contiennent la vraie valeur (cible : environ 8 sur 10).</p>`}
    <ol class="journal-corrections">${res.corrections.map((c) => html`<li class=${c.juste ? "" : "journal-faux"}>
      <p><strong>${c.juste ? "Juste" : "Manqué"}</strong> · ${c.enonce}</p>
      <p class="meta">${c.type === "binaire"
        ? html`Vous : ${c.choix ? "vrai" : "faux"} à <span class="chiffre">${pc(c.confiance)}</span> · réponse : ${c.reponse ? "vrai" : "faux"}`
        : html`Vous : entre <span class="chiffre">${nombre(c.bas)}</span> et <span class="chiffre">${nombre(c.haut)}</span> ${c.unite} · valeur : <span class="chiffre">${nombre(c.valeur)}</span> ${c.unite}`}</p>
      <p>${c.explication}</p>
      <p class="meta">Source : ${c.source.texte}</p>
    </li>`)}</ol>
    <div class="dossiers-actions"><button class="dl-bouton" onClick=${surSuite}>Retour au bilan</button></div>
  </section>`;
}

export function Exercices({ api }) {
  const [etape, setEtape] = useState("accueil");
  const [questions, setQuestions] = useState([]);
  const [reponses, setReponses] = useState([]);
  const [res, setRes] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [version, setVersion] = useState(0);
  async function commencer(type) {
    try {
      setErreur(null);
      const d = await api.get(`/api/journal/exercices/questions?n=10&type=${type}`);
      setQuestions(d.questions); setReponses([]); setEtape("serie");
    } catch (e) { setErreur(e); }
  }
  async function repondre(r) {
    const toutes = [...reponses, r];
    if (toutes.length < questions.length) { setReponses(toutes); return; }
    try {
      setRes(await api.post("/api/journal/exercices", { reponses: toutes }));
      setEtape("correction"); setVersion(version + 1);
    } catch (e) { setErreur(e); }
  }
  const retour = () => { setEtape("accueil"); setRes(null); };
  return html`<main class="dl-page journal-page">
    <nav class="dossiers-fil"><a href="#/journal">← Journal</a></nav>
    <header class="dl-entete"><div><p class="surtitre">Journal · exercices de calibration</p>
      <h1>S'entraîner à doser sa confiance</h1>
      <p class="chapeau">Vos vraies décisions mettront des mois à se résoudre. Ces questions à réponse connue (calculs, unités, astronomie, dates) vous montrent en quelques minutes si vos « 90 % » sont justes neuf fois sur dix.</p>
    </div></header>
    <${Note} type="info">Ces scores sont tenus à part : ils n'entrent jamais dans la calibration de vos décisions réelles.</${Note}>
    <${Erreur} erreur=${erreur} />
    ${etape === "accueil" && html`
      <div class="dossiers-actions">${SERIES.map(([t, l], k) => html`<button class=${"dl-bouton" + (k ? " dl-bouton--secondaire" : "")} onClick=${() => commencer(t)}>${l}</button>`)}</div>
      <div class="journal-espace"></div>
      <${Bilan} api=${api} version=${version} surEffacer=${() => setVersion(version + 1)} />`}
    ${etape === "serie" && questions.length > 0 && html`<${Question} key=${questions[reponses.length].id} q=${questions[reponses.length]}
      rang=${reponses.length + 1} total=${questions.length} surReponse=${repondre} surAbandon=${retour} />`}
    ${etape === "correction" && res && html`<${Correction} res=${res} surSuite=${retour} />`}
  </main>`;
}
