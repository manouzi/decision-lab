// Accueil de Decision Lab (propriété : direction artistique).
// Composition éditoriale, pas un tableau de bord : une question à poser, les dossiers à
// reprendre, la prochaine réévaluation, une expérience courte, la table des ateliers.
import { render } from "preact";
import { useState, useEffect } from "preact/hooks";
import { html, Bouton } from "@ui/composants.js";

const LIBELLES_LENTILLES = { carte: "carte", decision: "décision", futurs: "futurs", strategie: "stratégie", critique: "critique", journal: "journal" };
const PLURIELS = { carte: "cartes", decision: "décisions", futurs: "futurs", strategie: "stratégies", critique: "critiques", journal: "entrées de journal" };

// Principes du mandat, affichés en rotation quotidienne (déterministe, pas aléatoire).
const PRINCIPES = [
  ["Une conclusion n'est jamais plus solide que son hypothèse la plus fragile.", "hypothese"],
  ["Un lien dessiné n'est pas une preuve de causalité.", "incertain"],
  ["Une contrainte élimine ; un poids exprime une préférence.", "fait"],
  ["Prédire avant de regarder : c'est l'écart qui instruit.", "observation"],
  ["Une recommandation doit rester explicable, contestable et révisable.", "intuition"],
];

function ilYa(iso) {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 90) return "à l'instant";
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
  const j = Math.round(s / 86400);
  return j === 1 ? "hier" : `il y a ${j} jours`;
}
function dansCombien(dateIso) {
  const j = Math.round((new Date(dateIso + "T12:00:00") - new Date()) / 86400000);
  if (j < 0) return `en retard de ${-j} jour${j === -1 ? "" : "s"}`;
  if (j === 0) return "aujourd'hui";
  if (j === 1) return "demain";
  return `dans ${j} jours`;
}
const jourDeLAnnee = () => Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);

function Question({ api, naviguer }) {
  const [q, setQ] = useState("");
  const [erreur, setErreur] = useState(null);
  const envoyer = async (e) => {
    e.preventDefault();
    if (!q.trim()) return;
    try { const d = await api.post("/api/dossiers", { question: q.trim() }); naviguer(`dossiers/${d.id}`); }
    catch (err) { setErreur(String(err.message || err)); }
  };
  return html`<form class="acc-question" onSubmit=${envoyer}>
    <label for="acc-q" class="surtitre">Ouvrir un dossier</label>
    <textarea id="acc-q" rows="2" placeholder="Sur quelle question voulez-vous réfléchir ? Par exemple : comment répartir mon temps entre apprentissage et projets ?"
      value=${q} onInput=${(e) => setQ(e.currentTarget.value)}
      onKeyDown=${(e) => { if (e.key === "Enter" && !e.shiftKey) envoyer(e); }}></textarea>
    <div class="acc-question-pied">
      <span class="meta">Une question devient un dossier : carte, décision, futurs, critique et journal s'y rattachent.</span>
      <${Bouton} type="submit" desactive=${!q.trim()}>Ouvrir le dossier</${Bouton}>
    </div>
    ${erreur && html`<p class="meta" role="alert">${erreur}</p>`}
  </form>`;
}

function Dossiers({ dossiers, api, recharger }) {
  const [charge, setCharge] = useState(false);
  if (dossiers === null) return html`<p class="meta">Chargement des dossiers…</p>`;
  if (!dossiers.length) return html`<div class="acc-vide">
    <p class="prose">Aucun dossier pour l'instant. Posez une question ci-dessus, ou explorez d'abord un exemple fictif : le parcours d'Inès Marchal, qui hésite entre apprentissage et projets.</p>
    <${Bouton} variante="secondaire" desactive=${charge} surClic=${async () => { setCharge(true); try { await api.post("/api/systeme/exemples"); } finally { recharger(); } }}>Installer les exemples fictifs</${Bouton}>
  </div>`;
  return html`<ol class="acc-dossiers">${dossiers.slice(0, 5).map((d, i) => {
    const lentilles = Object.entries(d.lentilles || {}).filter(([, n]) => n > 0);
    return html`<li>
      <a href=${"#/dossiers/" + d.id}>
        <span class="acc-num chiffre">${String(i + 1).padStart(2, "0")}</span>
        <span class="acc-dossier-corps">
          <span class="acc-dossier-q">${d.question}</span>
          <span class="meta">${ilYa(d.modifie)}${d.horizon ? " · horizon " + d.horizon : ""}${d.fictif ? " · fictif" : ""}
            ${lentilles.length ? " · " + lentilles.map(([g, n]) => (n > 1 ? `${n} ${PLURIELS[g]}` : LIBELLES_LENTILLES[g])).join(", ") : " · aucune lentille encore"}</span>
        </span>
        <span class="acc-fleche" aria-hidden="true">→</span>
      </a>
    </li>`;
  })}</ol>`;
}

// Expériences d'une minute : deux clics, un résultat en vingt secondes (modèles mentaux).
const MINUTE = ["regression-moyenne", "raisonnement-bayesien"];

function Marge({ dossiers, modules, aReevaluer, previsions, modeles }) {
  // Source principale : le journal (y compris les entrées hors dossier) ; repli : les dossiers.
  const depuisJournal = (aReevaluer || []).map((j) => ({ id: j.id, titre: j.titre, date: j.date_reevaluation, en_retard: j.en_retard,
    dossier: (dossiers || []).find((d) => d.id === j.dossier) || null }));
  const depuisDossiers = (dossiers || []).filter((d) => d.prochaine_reevaluation).map((d) => ({ ...d.prochaine_reevaluation, dossier: d }));
  const reev = (depuisJournal.length ? depuisJournal : depuisDossiers).sort((a, b) => a.date.localeCompare(b.date))[0];
  const experiences = modules.filter((m) => m.famille === "experience");
  // Parcours guidé : le parcours de référence d'abord ; sinon une expérience du Playground.
  const parcours = modules.find((m) => m.id === "parcours");
  const exp = parcours ? { ...parcours, sous_titre: parcours.sous_titre || "Un parcours guidé, avec un personnage fictif : prédire, simuler, comparer.", lien: "Commencer le parcours →" }
    : experiences.length ? experiences[jourDeLAnnee() % experiences.length] : null;
  const [principe] = PRINCIPES[jourDeLAnnee() % PRINCIPES.length];
  return html`<aside class="acc-marge">
    <section>
      <h2 class="acc-h">Prochaine réévaluation</h2>
      ${reev ? html`<a class="acc-bloc" href=${"#/journal/" + reev.id}>
          <span class=${"acc-date chiffre" + (reev.en_retard ? " retard" : "")}>${dansCombien(reev.date)}</span>
          <span>${reev.titre}</span>${reev.dossier && html`<span class="meta">${reev.dossier.question}</span>`}</a>`
        : html`<p class="meta">Aucune décision à réévaluer. Une décision notée au journal reçoit une date de réévaluation : c'est là qu'on apprend de ses prévisions.</p>`}
      ${previsions && previsions.length > 0 && html`<a class="acc-lien acc-previsions" href=${"#/journal/" + previsions[0].entree}>
        ${previsions.length === 1 ? "Une prévision attend son issue" : `${previsions.length} prévisions attendent leur issue`} →</a>`}
    </section>
    ${(() => {
      // Ordre de préférence fixe : la régression vers la moyenne se manipule en deux clics.
      const m = MINUTE.map((id) => (modeles || []).find((x) => x.id === id)).find(Boolean) || null;
      return m && html`<section>
        <h2 class="acc-h">Une minute pour tester</h2>
        <a class="acc-bloc" href=${"#/modeles/" + m.id}><span class="acc-exp-titre">${m.titre}</span>${m.accroche && html`<span class="meta">${m.accroche}</span>`}<span class="acc-lien">Manipuler le modèle →</span></a>
      </section>`;
    })()}
    <section>
      <h2 class="acc-h">Un parcours guidé</h2>
      ${exp ? html`<a class="acc-bloc" href=${"#/" + exp.id}><span class="acc-exp-titre">${exp.titre}</span>${exp.sous_titre && html`<span class="meta">${exp.sous_titre}</span>`}<span class="acc-lien">${exp.lien || "Commencer →"}</span></a>`
        : html`<p class="meta">Les expériences interactives arrivent bientôt.</p>`}
    </section>
    <section class="acc-principe">
      <span class="surtitre">Principe</span>
      <p>${principe}</p>
    </section>
  </aside>`;
}

function TableAteliers({ modules, modeles }) {
  const ateliers = modules.filter((m) => m.famille === "atelier");
  const experiences = modules.filter((m) => m.famille === "experience");
  const biblio = modules.filter((m) => m.famille === "bibliotheque");
  const groupe = (titre, liste, vide) => html`<div class="acc-groupe">
    <h3 class="acc-h">${titre}</h3>
    ${liste.length ? html`<ul>${liste.map((m) => html`<li><a href=${"#/" + m.id}><span>${m.titre}</span>${m.sous_titre && html`<span class="meta">${m.sous_titre}</span>`}</a></li>`)}</ul>`
      : html`<p class="meta">${vide}</p>`}
  </div>`;
  return html`<section class="acc-table">
    <h2 class="acc-titre-section">Table des matières</h2>
    <div class="acc-table-grille">
      ${groupe("Ateliers", ateliers, "Les ateliers arrivent.")}
      <div class="acc-groupe"><h3 class="acc-h">Expériences</h3><ul>
        ${experiences.map((m) => html`<li><a href=${"#/" + m.id}><span>${m.titre}</span>${m.sous_titre && html`<span class="meta">${m.sous_titre}</span>`}</a></li>`)}
        ${modules.some((m) => m.id === "modeles") && html`<li><a href="#/modeles"><span>Modèles mentaux</span><span class="meta">${modeles && modeles.length ? modeles.length + " modèles, chacun avec son expérience manipulable" : "Chaque modèle avec son expérience manipulable"}</span></a></li>`}
        ${modules.some((m) => m.id === "studio") && html`<li><a href="#/studio"><span>Expériences du Decision Studio</span><span class="meta">Optimiser pour soi, coopérer, chercher l'information</span></a></li>`}
        ${!experiences.length && !modules.some((m) => m.id === "modeles") && html`<li class="meta">Les expériences arrivent.</li>`}
      </ul></div>
      <div class="acc-groupe"><h3 class="acc-h">Bibliothèque</h3><ul>
        ${biblio.map((m) => html`<li><a href=${"#/" + m.id}><span>${m.titre}</span>${m.sous_titre && html`<span class="meta">${m.sous_titre}</span>`}</a></li>`)}
        <li><a href="/bibliotheque/" target="_blank" rel="noopener"><span>Bibliothèque HTML ↗</span><span class="meta">Concepts, méthodes et références vérifiables, à trois niveaux de lecture</span></a></li>
      </ul></div>
    </div>
  </section>`;
}

function Accueil({ api, naviguer, modules }) {
  const [dossiers, setDossiers] = useState(null);
  const [aReevaluer, setAReevaluer] = useState(null);
  const [previsions, setPrevisions] = useState([]);
  const [nbDossiers, setNbDossiers] = useState(0);
  // Source unique : /api/systeme/accueil (architecture). Repli sur les routes séparées si elle manque.
  const charger = () => api.get("/api/systeme/accueil?jours=60&limite=5").then((a) => {
    setDossiers(a.dossiers_recents || []); setNbDossiers(a.nb_dossiers || 0);
    setAReevaluer(a.reevaluations || []); setPrevisions(a.previsions_a_resoudre || []);
  }, () => {
    api.get("/api/dossiers").then((d) => { setDossiers(d); setNbDossiers(d.length); }, () => setDossiers([]));
    api.get("/api/journal/a-reevaluer?jours=60").then(setAReevaluer, () => setAReevaluer([]));
  });
  const [modeles, setModeles] = useState([]);
  useEffect(() => { charger(); if (modules.some((m) => m.id === "modeles")) api.get("/api/modeles").then((r) => setModeles(r.modeles || []), () => {}); }, []);
  return html`<main class="acc">
    <header class="acc-tete">
      <div class="surtitre">Laboratoire de pensée systémique et de décision</div>
      <h1>Comprendre avant de choisir.</h1>
      <p class="chapeau">Cartographier un système, comparer des options sous incertitude, simuler des futurs, puis revenir vérifier ce que l'on avait prévu.</p>
    </header>
    <div class="acc-corps">
      <div class="acc-principal">
        <${Question} api=${api} naviguer=${naviguer} />
        <section>
          <h2 class="acc-titre-section">Reprendre un dossier</h2>
          <${Dossiers} dossiers=${dossiers} api=${api} recharger=${charger} />
          ${nbDossiers > Math.min(5, (dossiers || []).length) && html`<a class="acc-lien" href="#/dossiers">Tous les dossiers (${nbDossiers}) →</a>`}
        </section>
      </div>
      <${Marge} dossiers=${dossiers} modules=${modules} aReevaluer=${aReevaluer} previsions=${previsions} modeles=${modeles} />
    </div>
    <${TableAteliers} modules=${modules} modeles=${modeles} />
  </main>`;
}

const STYLE = `
.acc { max-width: 1240px; margin: 0 auto; padding: var(--e-8) var(--e-6) var(--e-8); }
.acc-tete { max-width: 760px; margin-bottom: var(--e-7); }
.acc-tete h1 { font-size: 56px; line-height: 1.04; margin: var(--e-3) 0 var(--e-4); letter-spacing: -.02em; font-weight: 360; }
.acc-corps { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: var(--e-8); align-items: start; }
.acc-question { display: grid; gap: var(--e-3); padding-bottom: var(--e-6); margin-bottom: var(--e-6); border-bottom: 1px solid var(--trait); }
.acc-question textarea { width: 100%; resize: none; border: 0; border-bottom: 1.5px solid var(--encre); background: transparent;
  font-family: var(--police-texte); font-size: 26px; line-height: 1.35; padding: var(--e-2) 0; color: var(--encre); }
.acc-question textarea::placeholder { color: var(--encre-3); font-style: italic; }
.acc-question textarea:focus { outline: none; border-bottom-color: var(--accent); }
.acc-question-pied { display: flex; justify-content: space-between; gap: var(--e-4); align-items: center; }
.acc-titre-section { font-family: var(--police-ui); font-size: var(--taille-0); letter-spacing: .14em; text-transform: uppercase; color: var(--encre-2); font-weight: 500; margin: 0 0 var(--e-3); }
.acc-previsions { display: inline-block; margin-top: var(--e-3); }
.acc-dossiers { list-style: none; margin: 0 0 var(--e-4); padding: 0; border-top: 1px solid var(--trait-fort); }
.acc-dossiers li { border-bottom: 1px solid var(--trait); }
.acc-dossiers a { display: grid; grid-template-columns: 40px 1fr 24px; gap: var(--e-3); padding: var(--e-4) 0; text-decoration: none; color: var(--encre); align-items: baseline; transition: background var(--t-court); }
.acc-dossiers a:hover { background: linear-gradient(to right, transparent, var(--surface) 20%, var(--surface) 80%, transparent); }
.acc-dossiers a:hover .acc-fleche { transform: translateX(3px); color: var(--accent); }
.acc-num { color: var(--accent-2); font-size: var(--taille-1); }
.acc-dossier-corps { display: grid; gap: 2px; }
.acc-dossier-q { font-family: var(--police-texte); font-size: 21px; line-height: 1.3; }
.acc-fleche { color: var(--encre-3); transition: transform var(--t-court), color var(--t-court); }
.acc-vide { padding: var(--e-4) 0; border-top: 1px solid var(--trait-fort); }
.acc-marge { display: grid; gap: var(--e-6); border-left: 1px solid var(--trait); padding-left: var(--e-5); }
.acc-h { font-family: var(--police-ui); font-size: var(--taille-0); letter-spacing: .14em; text-transform: uppercase; color: var(--encre-2); font-weight: 500; margin: 0 0 var(--e-3); }
.acc-bloc { display: grid; gap: 4px; text-decoration: none; color: var(--encre); }
.acc-bloc:hover .acc-lien, .acc-bloc:hover .acc-exp-titre { color: var(--accent); }
.acc-date { font-size: 22px; color: var(--encre); } .acc-date.retard { color: var(--alerte); }
.acc-exp-titre { font-family: var(--police-texte); font-size: 21px; line-height: 1.25; transition: color var(--t-court); }
.acc-lien { font-size: var(--taille-1); color: var(--accent); text-decoration: none; }
.acc-principe { border-top: 1px solid var(--trait-fort); padding-top: var(--e-3); }
.acc-principe p { font-family: var(--police-texte); font-style: italic; font-size: 19px; line-height: 1.4; margin: var(--e-2) 0 0; color: var(--encre-2); }
.acc-table { margin-top: var(--e-8); border-top: 1px solid var(--trait-fort); padding-top: var(--e-4); }
.acc-table-grille { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--e-6); margin-top: var(--e-4); }
.acc-groupe ul { list-style: none; padding: 0; margin: 0; }
.acc-groupe li a { display: grid; gap: 2px; padding: var(--e-2) 0; text-decoration: none; color: var(--encre); border-bottom: 1px dotted var(--trait); }
.acc-groupe li a span:first-child { font-family: var(--police-texte); font-size: 18px; }
.acc-groupe li a:hover span:first-child { color: var(--accent); }
@media (max-width: 1100px) { .acc-corps { grid-template-columns: 1fr; gap: var(--e-6); } .acc-marge { border-left: 0; padding-left: 0; border-top: 1px solid var(--trait); padding-top: var(--e-5); grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); } .acc-tete h1 { font-size: 44px; } }
`;

export function monter(racine, ctx) {
  const style = document.createElement("style"); style.textContent = STYLE; document.head.appendChild(style);
  render(html`<${Accueil} api=${ctx.api} naviguer=${ctx.naviguer} modules=${ctx.modules} />`, racine);
  return () => { render(null, racine); style.remove(); };
}
