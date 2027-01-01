// Module Critical Thinking (mandat §7) : déposer une affirmation et l'examiner, sans IA.
// Routes : #/critique[?dossier=<id>] · #/critique/<id> (ou #/critique/examen/<id>) · #/critique/methode/<id> · #/critique/bayes
// Rattachement à un dossier (CONTRATS §3) : le document porte « dossier: <id> » ; « titre » reprend l'affirmation.
import { h, render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import htm from "htm";

const html = htm.bind(h);
const GENRE = "critique";

function chargerStyle() {
  if (document.getElementById("style-critique")) return;
  const l = document.createElement("link");
  l.id = "style-critique"; l.rel = "stylesheet"; l.href = "/web/modules/critique/critique.css";
  document.head.append(l);
}

const STATUTS = [["fait", "Fait établi"], ["observation", "Observation"], ["hypothese", "Hypothèse"], ["intuition", "Intuition"]];
const RUBRIQUES = [
  { id: "preuves", titre: "Preuves disponibles", q: "Sur quoi repose l’affirmation ? Et qu’est-ce qui la contredit ? Notez la nature de chaque élément.", preuve: true },
  { id: "hypotheses_implicites", titre: "Hypothèses implicites", q: "Que faut-il supposer vrai, sans le dire, pour que l’affirmation tienne ?" },
  { id: "contre_exemples", titre: "Contre-exemples", q: "Connaissez-vous un cas où ce n’est pas vrai ? Où chercheriez-vous ?" },
  { id: "explications_alternatives", titre: "Explications alternatives", q: "Quelles autres explications rendraient compte des mêmes observations ?" },
  { id: "informations_manquantes", titre: "Informations manquantes", q: "Quelle information changerait le plus votre jugement si vous l’aviez ?" },
  { id: "biais", titre: "Biais possibles", q: "Lesquels de ces pièges pourraient influencer votre jugement ici ?", biais: true },
  { id: "acteurs", titre: "Intérêts des acteurs", q: "Qui a intérêt à ce que l’on croie cette affirmation ? À ce qu’on la rejette ?", acteur: true },
  { id: "arguments_opposes", titre: "Arguments opposés", q: "Quelle est la meilleure objection qu’une personne compétente pourrait faire ?" },
  { id: "conditions_refutation", titre: "Conditions de réfutation", q: "Qu’observeriez-vous si l’affirmation était fausse ? Qu’est-ce qui vous ferait changer d’avis ?" },
];
const TITRE_RUB = Object.fromEntries(RUBRIQUES.map((r) => [r.id, r.titre]));
const pct = (x, d = 0) => (100 * x).toLocaleString("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: d }) + " %";

function nouvelExamen(affirmation, dossier = null) {
  const e = { affirmation, titre: affirmation, dossier, contexte: "", fictif: true, confiance_initiale: null, confiance_finale: null, methode: null, reponses: {} };
  RUBRIQUES.forEach((r) => { e[r.id] = []; });
  return e;
}

function Limites({ limites }) {
  return html`<details class="ct-limites-outil"><summary>Ce que cet outil ne peut pas faire</summary>
    <ul>${limites.map((l) => html`<li>${l}</li>`)}</ul></details>`;
}

// ---------------------------------------------------------------- accueil
function Accueil({ ctx }) {
  const dossierId = ctx.route.requete.get("dossier");
  const [dossier, setDossier] = useState(null);
  const [texte, setTexte] = useState("");
  const [examens, setExamens] = useState([]);
  const [methodes, setMethodes] = useState([]);
  useEffect(() => {
    ctx.api.get(`/api/documents/${GENRE}`).then(setExamens).catch(() => {});
    ctx.api.get("/api/critique/methodes").then(setMethodes);
    if (dossierId) ctx.api.get(`/api/dossiers/${dossierId}`).then((d) => {
      setDossier(d);
      const q = (d?.contenu?.question || "").trim();
      if (q) setTexte((t) => t || q);
    }, () => setDossier(false));
  }, [dossierId]);
  async function deposer(e) {
    e.preventDefault();
    if (!texte.trim()) return;
    const rattacher = dossierId && dossier !== false;
    const doc = await ctx.api.post(`/api/documents/${GENRE}`, nouvelExamen(texte.trim(), rattacher ? dossierId : null));
    if (rattacher) {
      try { await ctx.api.post(`/api/dossiers/${encodeURIComponent(dossierId)}/liens`, { genre: GENRE, id: doc.id }); }
      catch { /* le champ « dossier » suffit à la résolution côté dossier */ }
    }
    ctx.naviguer(`critique/${doc.id}`);
  }
  const exemples = ["Le télétravail rend les équipes moins productives.", "Les études montrent que tout le monde apprend mieux en vidéo.",
    "Si je quitte mon emploi pour me former, je trouverai un meilleur poste en un an."];
  return html`<div class="ct-accueil">
    <header class="ct-entete"><p class="ct-surtitre">Esprit critique</p><h1>Examiner une idée</h1>
      <p class="ct-chapeau">Déposez une affirmation — la vôtre, celle d’un article, d’un collègue. Le laboratoire ne vous dira pas si elle est vraie :
      il vous aide à voir sur quoi elle repose, ce qui la menace, et ce qu’il faudrait savoir.</p></header>
    ${dossierId && html`<div class="ct-dossier">${dossier === false ? html`Dossier introuvable : l’examen ne sera pas rattaché.`
      : html`<span>Rattaché au dossier <a href=${`#/dossiers/${dossierId}`}>« ${dossier?.contenu?.question || "…"} »</a>.</span>
      <span class="ct-aide">La question du dossier est proposée comme point de départ. Une question s’examine mal : reformulez-la en affirmation (par exemple l’hypothèse dont dépend la décision).</span>
      <a class="ct-bouton-discret ct-retour" href=${`#/dossiers/${dossierId}`}>← Retour au dossier</a>`}</div>`}
    <form class="ct-depot" onSubmit=${deposer}>
      <textarea rows="3" value=${texte} onInput=${(e) => setTexte(e.target.value)} placeholder="Une affirmation à examiner…" aria-label="Affirmation"></textarea>
      <div class="ct-depot-pied"><span class="ct-aide">Exemples :</span>
        ${exemples.map((x) => html`<button type="button" class="ct-puce" onClick=${() => setTexte(x)}>${x}</button>`)}
        <button type="submit" class="ct-bouton" disabled=${!texte.trim()}>Examiner</button></div>
    </form>
    ${examens.length > 0 && html`<section><h2 class="ct-section">Vos examens</h2><ul class="ct-examens">
      ${examens.map((d) => html`<li><a href=${`#/critique/${d.id}`}><span class="ct-ex-aff">${d.contenu.affirmation || "(sans affirmation)"}</span>
        <span class="ct-aide">${new Date(d.modifie).toLocaleDateString("fr-FR")} · ${RUBRIQUES.filter((r) => (d.contenu[r.id] || []).length).length}/9 rubriques</span></a></li>`)}</ul></section>`}
    <section><h2 class="ct-section">Dix méthodes de pensée</h2><ul class="ct-methodes">
      ${methodes.map((m) => html`<li><a href=${`#/critique/methode/${m.id}`}><span class="ct-m-titre">${m.titre}</span><span class="ct-m-acc">${m.accroche}</span></a></li>`)}
      <li><a href="#/critique/bayes" class="ct-m-calc"><span class="ct-m-titre">Calculateur bayésien</span><span class="ct-m-acc">A priori × rapports de vraisemblance → a posteriori, pas à pas.</span></a></li></ul></section>
  </div>`;
}

// ---------------------------------------------------------------- éditeur de liste
function ListeRubrique({ rub, items, maj, biaisListe }) {
  const [brouillon, setBrouillon] = useState("");
  if (rub.biais) {
    const choisis = new Set(items.map((x) => x.id));
    return html`<ul class="ct-biais">${biaisListe.map((b) => html`<li><label>
      <input type="checkbox" checked=${choisis.has(b.id)} onChange=${(e) => maj(e.target.checked ? [...items, { id: b.id, texte: b.titre }] : items.filter((x) => x.id !== b.id))} />
      <span><strong>${b.titre}</strong>${b.solidite === "discute" && html` <em class="ct-discute" title=${b.note || ""}>effet discuté</em>`}<br /><span class="ct-aide">${b.question}</span></span></label></li>`)}</ul>`;
  }
  const ajouter = (e) => {
    e.preventDefault();
    if (!brouillon.trim()) return;
    const it = { texte: brouillon.trim() };
    if (rub.preuve) Object.assign(it, { sens: "pour", statut: "observation", force: "moyenne", source: "" });
    if (rub.acteur) it.interet = "";
    maj([...items, it]); setBrouillon("");
  };
  const changer = (i, champ, v) => maj(items.map((x, j) => (j === i ? { ...x, [champ]: v } : x)));
  return html`<div>
    <ul class="ct-items">${items.map((it, i) => html`<li class=${rub.preuve ? `ct-preuve sens-${it.sens}` : ""}>
      <input class="ct-item-texte" value=${it.texte} onInput=${(e) => changer(i, "texte", e.target.value)} aria-label="Élément" />
      ${rub.preuve && html`<div class="ct-item-meta">
        <select value=${it.sens} onChange=${(e) => changer(i, "sens", e.target.value)} aria-label="Sens"><option value="pour">soutient</option><option value="contre">contredit</option></select>
        <select value=${it.statut} onChange=${(e) => changer(i, "statut", e.target.value)} aria-label="Statut">${STATUTS.map(([k, l]) => html`<option value=${k}>${l}</option>`)}</select>
        <select value=${it.force} onChange=${(e) => changer(i, "force", e.target.value)} aria-label="Force"><option value="faible">faible</option><option value="moyenne">moyenne</option><option value="forte">forte</option></select>
        <input value=${it.source || ""} placeholder="source (facultatif)" onInput=${(e) => changer(i, "source", e.target.value)} aria-label="Source" /></div>`}
      ${rub.acteur && html`<input class="ct-item-interet" value=${it.interet || ""} placeholder="son intérêt…" onInput=${(e) => changer(i, "interet", e.target.value)} aria-label="Intérêt" />`}
      <button type="button" class="ct-suppr" title="Retirer" onClick=${() => maj(items.filter((_, j) => j !== i))}>×</button></li>`)}</ul>
    <form class="ct-ajout" onSubmit=${ajouter}><input value=${brouillon} onInput=${(e) => setBrouillon(e.target.value)} placeholder="Ajouter…" aria-label=${`Ajouter à ${rub.titre}`} />
      <button type="submit" class="ct-bouton-discret" disabled=${!brouillon.trim()}>Ajouter</button></form>
  </div>`;
}

// ---------------------------------------------------------------- calculateur bayésien
function Bayes({ ctx, aprioriInitial = 0.5, compact = false }) {
  const [apriori, setApriori] = useState(aprioriInitial);
  const [indices, setIndices] = useState([{ libelle: "Premier indice", rapport: 2 }]);
  const [res, setRes] = useState(null);
  const [erreur, setErreur] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => {
      ctx.api.post("/api/critique/bayes", { apriori, indices: indices.map((i) => ({ libelle: i.libelle || "indice", rapport: +i.rapport })) })
        .then((r) => { setRes(r); setErreur(null); }, (e) => setErreur(String(e.message || e)));
    }, 150);
    return () => clearTimeout(t);
  }, [apriori, indices]);
  const changer = (i, champ, v) => setIndices(indices.map((x, j) => (j === i ? { ...x, [champ]: v } : x)));
  const RAPPORTS = [[0.2, "fort contre"], [0.5, "plutôt contre"], [1, "neutre"], [2, "plutôt pour"], [5, "fort pour"]];
  return html`<div class=${"ct-bayes" + (compact ? " compact" : "")}>
    <label class="ct-curseur"><span>Probabilité a priori <strong>${pct(apriori, apriori < 0.1 ? 1 : 0)}</strong></span>
      <input type="range" min="0.01" max="0.99" step="0.01" value=${apriori} onInput=${(e) => setApriori(+e.target.value)} /></label>
    <table class="ct-table-indices"><thead><tr><th>Indice</th><th>Rapport de vraisemblance</th><th></th></tr></thead><tbody>
      ${indices.map((ind, i) => html`<tr>
        <td><input value=${ind.libelle} onInput=${(e) => changer(i, "libelle", e.target.value)} aria-label="Libellé de l'indice" /></td>
        <td><input type="number" min="0.01" step="0.1" value=${ind.rapport} onInput=${(e) => changer(i, "rapport", e.target.value)} aria-label="Rapport" />
          <span class="ct-rapports">${RAPPORTS.map(([v, l]) => html`<button type="button" class=${"ct-puce" + (+ind.rapport === v ? " actif" : "")} title=${l} onClick=${() => changer(i, "rapport", v)}>${v.toLocaleString("fr-FR")}</button>`)}</span></td>
        <td><button type="button" class="ct-suppr" onClick=${() => setIndices(indices.filter((_, j) => j !== i))}>×</button></td></tr>`)}
    </tbody></table>
    <button type="button" class="ct-bouton-discret" onClick=${() => setIndices([...indices, { libelle: `Indice ${indices.length + 1}`, rapport: 1 }])}>+ indice</button>
    <p class="ct-aide">Rapport de vraisemblance : combien de fois l’indice est plus probable si l’affirmation est vraie que si elle est fausse. 1 = l’indice n’apprend rien.</p>
    ${erreur && html`<p class="ct-erreur">${erreur}</p>`}
    ${res && !erreur && html`<div class="ct-bayes-res">
      <ol class="ct-etapes">
        <li><span>A priori</span><span class="ct-barre"><i style=${`width:${100 * res.resultat.apriori}%`}></i></span><strong>${pct(res.resultat.apriori, 1)}</strong></li>
        ${res.resultat.etapes.map((e) => html`<li class=${"sens-" + e.sens}><span>× ${e.rapport.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} · ${e.libelle}</span>
          <span class="ct-barre"><i style=${`width:${100 * e.probabilite_apres}%`}></i></span><strong>${pct(e.probabilite_apres, 1)}</strong></li>`)}
      </ol>
      <p class="ct-formule">cote a posteriori = ${res.resultat.cote_apriori.toLocaleString("fr-FR", { maximumFractionDigits: 3 })} × ${res.resultat.rapport_global.toLocaleString("fr-FR", { maximumFractionDigits: 3 })}
        = ${res.resultat.cote_aposteriori.toLocaleString("fr-FR", { maximumFractionDigits: 3 })} → <strong>${pct(res.resultat.aposteriori, 1)}</strong></p>
      ${res.avertissements.map((a) => html`<p class="ct-avert">${a}</p>`)}
      <details class="ct-hyp"><summary>Hypothèses et limites du calcul</summary><ul>${[...res.hypotheses, ...res.limites].map((x) => html`<li>${x}</li>`)}</ul></details>
    </div>`}
  </div>`;
}

// ---------------------------------------------------------------- méthode appliquée
function MethodeAppliquee({ ctx, examen, majExamen }) {
  const [methodes, setMethodes] = useState([]);
  const [m, setM] = useState(null);
  useEffect(() => { ctx.api.get("/api/critique/methodes").then(setMethodes); }, []);
  useEffect(() => { if (examen.methode) ctx.api.get(`/api/critique/methodes/${examen.methode}`).then(setM); else setM(null); }, [examen.methode]);
  const rep = examen.reponses || {};
  return html`<section class="ct-methode-appli">
    <h2>Suivre une méthode</h2>
    <select value=${examen.methode || ""} onChange=${(e) => majExamen({ methode: e.target.value || null })} aria-label="Méthode">
      <option value="">Choisir une méthode…</option>${methodes.map((x) => html`<option value=${x.id}>${x.titre}</option>`)}</select>
    ${m && html`<div class="ct-methode-q">
      <p class="ct-aide">${m.objectif} <a href=${`#/critique/methode/${m.id}`}>En savoir plus</a></p>
      ${m.application.map((q, i) => {
        const cle = `${m.id}-${i}`;
        return html`<div class="ct-question"><label>${q.question}
          <textarea rows="2" value=${rep[cle] || ""} onInput=${(e) => majExamen({ reponses: { ...rep, [cle]: e.target.value } })}></textarea></label>
          ${q.rubrique && (rep[cle] || "").trim() && html`<button type="button" class="ct-bouton-discret" onClick=${() => {
            const it = { texte: rep[cle].trim() };
            if (q.rubrique === "preuves") Object.assign(it, { sens: "pour", statut: "observation", force: "moyenne", source: "" });
            majExamen({ [q.rubrique]: [...(examen[q.rubrique] || []), it] });
          }}>Ajouter à « ${TITRE_RUB[q.rubrique]} »</button>`}</div>`;
      })}
      ${m.calculateur && html`<${Bayes} ctx=${ctx} compact=${true} aprioriInitial=${examen.confiance_initiale != null ? Math.min(0.99, Math.max(0.01, examen.confiance_initiale / 100)) : 0.5} />`}
    </div>`}
  </section>`;
}

function Regle({ x }) {
  return html`<details class=${"ct-regle " + x.gravite}>
    <summary>${x.titre}${x.extraits.length > 0 && html` <span class="ct-extraits">« ${x.extraits.join(" », « ")} »</span>`}</summary>
    <p><strong>${x.question}</strong></p><p class="ct-aide">${x.explication}</p></details>`;
}

// ---------------------------------------------------------------- examen
function Examen({ ctx, id }) {
  const [doc, setDoc] = useState(null);
  const [e, setE] = useState(null);
  const [analyse, setAnalyse] = useState(null);
  const [etat, setEtat] = useState("");
  const [biaisListe, setBiais] = useState([]);
  const minuterie = useRef();
  useEffect(() => {
    ctx.api.get(`/api/documents/${GENRE}/${id}`).then((d) => { setDoc(d); setE({ ...nouvelExamen(""), ...d.contenu }); }, () => setDoc(false));
    ctx.api.get("/api/critique/biais").then(setBiais);
  }, [id]);
  useEffect(() => {
    if (!e) return;
    const t = setTimeout(() => ctx.api.post("/api/critique/analyse", { affirmation: e.affirmation, examen: e }).then(setAnalyse), 250);
    return () => clearTimeout(t);
  }, [e]);
  function majExamen(partiel) {
    setE((ancien) => {
      const nouveau = { ...ancien, ...partiel };
      setEtat("modifié…");
      clearTimeout(minuterie.current);
      minuterie.current = setTimeout(() => ctx.api.put(`/api/documents/${GENRE}/${id}`, nouveau)
        .then(() => setEtat("enregistré"), () => setEtat("échec de l’enregistrement")), 700);
      return nouveau;
    });
  }
  if (doc === false) return html`<p class="ct-vide">Examen introuvable. <a href="#/critique">Retour</a></p>`;
  if (!e) return html`<p class="ct-vide">Chargement…</p>`;
  const r = analyse?.resultat;
  const avantConfiance = e.confiance_initiale == null;
  return html`<div class="ct-examen">
    <nav class="ct-fil"><a href="#/critique">Esprit critique</a> › examen <span class="ct-etat">${etat}</span>
      ${e.dossier && html`<a class="ct-bouton-discret ct-retour" href=${`#/dossiers/${encodeURIComponent(e.dossier)}`}>← Retour au dossier</a>`}</nav>
    <textarea class="ct-affirmation" rows="2" value=${e.affirmation} onInput=${(x) => majExamen({ affirmation: x.target.value, titre: x.target.value })} aria-label="Affirmation examinée"></textarea>
    ${avantConfiance ? html`<div class="ct-confiance-initiale">
        <p><strong>Avant d’examiner :</strong> à quel point croyez-vous cette affirmation ? Votre réponse restera visible, pour la comparer à la fin.</p>
        <div class="ct-echelle">${[5, 20, 35, 50, 65, 80, 95].map((v) => html`<button type="button" class="ct-puce" onClick=${() => majExamen({ confiance_initiale: v })}>${v} %</button>`)}</div></div>`
      : html`<div class="ct-grille">
      <div class="ct-principal">
        ${RUBRIQUES.map((rub, i) => html`<section class="ct-rub" id=${"rub-" + rub.id}>
          <h2><span>${i + 1}</span>${rub.titre} <em class="ct-compte">${(e[rub.id] || []).length || ""}</em></h2>
          <p class="ct-q">${rub.q}</p>
          <${ListeRubrique} rub=${rub} items=${e[rub.id] || []} maj=${(items) => majExamen({ [rub.id]: items })} biaisListe=${biaisListe} />
        </section>`)}
        <${MethodeAppliquee} ctx=${ctx} examen=${e} majExamen=${majExamen} />
        <section class="ct-rub ct-conclusion"><h2>Et maintenant ?</h2>
          <label class="ct-curseur"><span>Votre confiance après examen <strong>${e.confiance_finale ?? "—"} ${e.confiance_finale != null ? "%" : ""}</strong></span>
            <input type="range" min="0" max="100" step="5" value=${e.confiance_finale ?? e.confiance_initiale} onInput=${(x) => majExamen({ confiance_finale: +x.target.value })} /></label>
          <p class="ct-aide">Avant : ${e.confiance_initiale} %. Changer d’avis n’est ni une victoire ni une défaite ; ne pas bouger non plus. Ce qui compte, c’est que la confiance suive les raisons.</p>
          <label class="ct-champ">Reformulation plus juste (facultatif)
            <textarea rows="2" value=${e.reformulation || ""} onInput=${(x) => majExamen({ reformulation: x.target.value })}></textarea></label>
        </section>
      </div>
      <aside class="ct-lateral">
        <div class="ct-carte-lat">
          <h3>Bilan</h3>
          ${r && html`<p class="ct-jauge"><span style=${`width:${(100 * r.bilan.rubriques_examinees) / 9}%`}></span></p>
          <p class="ct-aide">${r.bilan.rubriques_examinees} rubriques sur 9 examinées · ${r.bilan.preuves_pour} preuve(s) pour, ${r.bilan.preuves_contre} contre</p>
          ${analyse.maillon_faible && html`<p class="ct-maillon">Maillon faible : « ${analyse.maillon_faible.ref} » <em>(${STATUTS.find((s) => s[0] === analyse.maillon_faible.statut)?.[1]})</em><br />
            <span class="ct-aide">La conclusion n’est pas plus solide que cet élément.</span></p>`}
          <p class="ct-aide">Confiance initiale : ${e.confiance_initiale} % <button type="button" class="ct-lien" onClick=${() => majExamen({ confiance_initiale: null })}>modifier</button></p>`}
        </div>
        <div class="ct-carte-lat">
          <h3>Dans la formulation</h3>
          ${r && r.indices_texte.length === 0 && html`<p class="ct-aide">Aucune règle de formulation déclenchée — ce qui ne prouve pas que l’affirmation soit solide.</p>`}
          ${r && r.indices_texte.map((x) => html`<${Regle} x=${x} />`)}
          ${r && r.lacunes.length > 0 && html`<h3 class="ct-h3-suite">Encore à examiner</h3>
            <p class="ct-aide">Ce n’est pas un reproche : la liste raccourcit à mesure que vous remplissez les rubriques.</p>
            ${r.lacunes.map((x) => html`<${Regle} x=${x} />`)}`}
          ${analyse && html`<${Limites} limites=${analyse.limites} />`}
        </div>
      </aside>
    </div>`}
  </div>`;
}

// ---------------------------------------------------------------- page méthode
function Methode({ ctx, id }) {
  const [m, setM] = useState(null);
  const [vue, setVue] = useState(false);
  useEffect(() => { ctx.api.get(`/api/critique/methodes/${id}`).then(setM, () => setM(false)); window.scrollTo(0, 0); }, [id]);
  if (m === false) return html`<p class="ct-vide">Méthode introuvable.</p>`;
  if (!m) return html`<p class="ct-vide">Chargement…</p>`;
  const bloc = (titre, champ) => html`<section class="ct-m-bloc"><h2>${titre}</h2><div class="ct-prose" dangerouslySetInnerHTML=${{ __html: m[champ + "_html"] }}></div></section>`;
  return html`<article class="ct-methode">
    <nav class="ct-fil"><a href="#/critique">Esprit critique</a> › méthodes</nav>
    <header class="ct-entete"><p class="ct-surtitre">Méthode</p><h1>${m.titre}</h1><p class="ct-chapeau">${m.accroche}</p></header>
    ${bloc("Objectif", "objectif")}${bloc("Fonctionnement", "fonctionnement")}
    <div class="ct-deux">${bloc("Avantages", "avantages")}${bloc("Limites", "limites")}</div>
    ${bloc("Exemple", "exemple")}
    <section class="ct-m-bloc ct-exo"><h2>Exercice</h2><div class="ct-prose" dangerouslySetInnerHTML=${{ __html: m.exercice_html }}></div>
      ${vue ? html`<div class="ct-prose ct-corr" dangerouslySetInnerHTML=${{ __html: m.correction_html }}></div>` : html`<button type="button" class="ct-bouton-discret" onClick=${() => setVue(true)}>Voir une correction</button>`}</section>
    <section class="ct-m-bloc"><h2>Application concrète</h2><p>Les questions que le laboratoire vous posera si vous suivez cette méthode dans un examen :</p>
      <ol>${m.application.map((q) => html`<li>${q.question}${q.rubrique && html` <span class="ct-aide">→ ${TITRE_RUB[q.rubrique]}</span>`}</li>`)}</ol>
      ${m.calculateur && html`<${Bayes} ctx=${ctx} />`}
      <a class="ct-bouton" href="#/critique">Appliquer à une affirmation</a></section>
  </article>`;
}

function App({ ctx }) {
  const [s0, s1] = ctx.route.segments;
  if (s0 === "examen" && s1) return html`<${Examen} ctx=${ctx} id=${s1} key=${s1} />`;
  if (s0 === "methode" && s1) return html`<${Methode} ctx=${ctx} id=${s1} key=${s1} />`;
  if (s0 && !["examen", "methode", "bayes"].includes(s0)) return html`<${Examen} ctx=${ctx} id=${s0} key=${s0} />`;
  if (s0 === "bayes") return html`<div class="ct-page-bayes"><nav class="ct-fil"><a href="#/critique">Esprit critique</a> › calculateur</nav>
    <header class="ct-entete"><p class="ct-surtitre">Mise à jour bayésienne</p><h1>Réviser sa confiance, indice par indice</h1>
    <p class="ct-chapeau">Fixez ce que vous croyiez avant, puis la force de chaque indice. Le calcul est exact ; ses entrées restent vos estimations.</p></header>
    <${Bayes} ctx=${ctx} /></div>`;
  return html`<${Accueil} ctx=${ctx} />`;
}

export function monter(racine, ctx) {
  chargerStyle();
  const conteneur = document.createElement("div");
  conteneur.className = "ct-module";
  racine.append(conteneur);
  render(html`<${App} ctx=${ctx} />`, conteneur);
  return () => render(null, conteneur);
}
