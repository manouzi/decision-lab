// Module Mental Models (mandat §9) : bibliothèque, carte des relations, parcours, fiches.
// Routes : #/modeles · #/modeles/carte · #/modeles/parcours/<id> · #/modeles/<id>[?parcours=<id>]
import { h, render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import htm from "htm";
import { dessinerIllustration } from "./illustration.js";
import { monterCarteModeles } from "./carte.js";

const html = htm.bind(h);

function chargerStyle() {
  if (document.getElementById("style-modeles")) return;
  const l = document.createElement("link");
  l.id = "style-modeles"; l.rel = "stylesheet"; l.href = "/web/modules/modeles/modeles.css";
  document.head.append(l);
}

const RUBRIQUES = [
  ["introduction", "1", "Introduction"], ["explication", "2", "Explication approfondie"],
  ["illustration", "3", "Illustration"], ["exemples", "4–5", "Exemples"], ["experience", "6", "Expérience"],
  ["exercice", "7–8", "Exercice et correction"], ["limites", "9", "Limites"],
  ["associes", "10", "Concepts associés"], ["sources", "11", "Sources"],
];

// Intercepte les ancres internes (#ref-…) qui, sinon, changeraient la route.
function ancresLocales(ev) {
  const a = ev.target.closest?.("a[href^='#ref-'], a[href^='#rub-']");
  if (!a) return;
  ev.preventDefault();
  document.getElementById(a.getAttribute("href").slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function Html({ contenu, classe = "" }) {
  return html`<div class=${"mm-prose " + classe} dangerouslySetInnerHTML=${{ __html: contenu || "" }}></div>`;
}

function Illustration({ ill }) {
  const ref = useRef();
  useEffect(() => dessinerIllustration(ref.current, ill), [ill]);
  return html`<figure class="mm-figure"><div ref=${ref}></div>
    ${ill.legende_html && html`<figcaption dangerouslySetInnerHTML=${{ __html: ill.legende_html }}></figcaption>`}</figure>`;
}

function Experience({ exp, idModele }) {
  const ref = useRef();
  const cle = `dl-prediction-${idModele}`;
  const [prediction, setPrediction] = useState(() => localStorage.getItem(cle));
  const [brouillon, setBrouillon] = useState("");
  const ouverte = !exp.prediction || prediction !== null;
  useEffect(() => {
    if (!ouverte || !ref.current) return;
    let detruire = null, actif = true;
    import(`./experiences/${exp.composant}.js`).then((m) => { if (actif) detruire = m.monter(ref.current, exp.parametres || {}); })
      .catch((e) => { ref.current.textContent = "L’expérience n’a pas pu se charger : " + e; });
    return () => { actif = false; try { detruire?.(); } catch {} if (ref.current) ref.current.replaceChildren(); };
  }, [ouverte, exp.composant]);
  const valider = (texte) => { localStorage.setItem(cle, texte); setPrediction(texte); };
  return html`<div class="mm-experience">
    <h3 class="mm-exp-titre">${exp.titre}</h3>
    <${Html} contenu=${exp.consigne} />
    ${exp.prediction && html`<div class=${"mm-prediction" + (ouverte ? " faite" : "")}>
      <p class="mm-prediction-q"><strong>Prédisez d’abord.</strong> ${exp.prediction}</p>
      ${ouverte
        ? html`<p class="mm-prediction-r">Votre prédiction : <em>${prediction || "(passée)"}</em>
            <button type="button" class="mm-bouton-discret" onClick=${() => { localStorage.removeItem(cle); setPrediction(null); }}>Refaire</button></p>`
        : html`<form class="mm-prediction-f" onSubmit=${(e) => { e.preventDefault(); valider(brouillon.trim()); }}>
            <input type="text" value=${brouillon} onInput=${(e) => setBrouillon(e.target.value)} placeholder="Votre estimation…" aria-label="Votre prédiction" />
            <button type="submit" class="mm-bouton" disabled=${!brouillon.trim()}>Voir l’expérience</button>
            <button type="button" class="mm-bouton-discret" onClick=${() => valider("")}>Passer</button></form>`}
    </div>`}
    <div ref=${ref} class=${"mm-exp-corps" + (ouverte ? "" : " voilee")}></div>
  </div>`;
}

function Exercice({ m }) {
  const cle = `dl-exercice-${m.id}`;
  const [reponse, setReponse] = useState(() => localStorage.getItem(cle) || "");
  const [vue, setVue] = useState(false);
  return html`<div class="mm-exercice">
    <${Html} contenu=${m.exercice} />
    <textarea rows="4" value=${reponse} placeholder="Votre réponse (gardée sur cet appareil)…" aria-label="Votre réponse"
      onInput=${(e) => { setReponse(e.target.value); localStorage.setItem(cle, e.target.value); }}></textarea>
    ${vue ? html`<div class="mm-correction"><h4>Correction</h4><${Html} contenu=${m.correction} /></div>`
      : html`<button type="button" class="mm-bouton" onClick=${() => setVue(true)}>${reponse.trim() ? "Comparer avec la correction" : "Voir la correction"}</button>`}
  </div>`;
}

function Fiche({ id, ctx, parcoursId }) {
  const [m, setM] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [liste, setListe] = useState(null);
  useEffect(() => { setM(null); ctx.api.get(`/api/modeles/${encodeURIComponent(id)}`).then(setM, (e) => setErreur(String(e))); window.scrollTo(0, 0); }, [id]);
  useEffect(() => { ctx.api.get("/api/modeles").then(setListe); }, []);
  if (erreur) return html`<p class="mm-vide">Modèle introuvable. <a href="#/modeles">Retour à la bibliothèque</a></p>`;
  if (!m) return html`<p class="mm-vide">Chargement…</p>`;
  const pc = parcoursId && liste?.parcours.find((p) => p.id === parcoursId);
  const rang = pc ? pc.modeles.indexOf(id) : -1;
  const lien = (mid) => `#/modeles/${mid}${pc ? `?parcours=${pc.id}` : ""}`;
  return html`<article class="mm-fiche" onClick=${ancresLocales}>
    <nav class="mm-fil"><a href="#/modeles">Modèles mentaux</a> <span>›</span> ${m.famille_libelle}
      ${pc && html` <span>·</span> parcours « <a href=${`#/modeles/parcours/${pc.id}`}>${pc.titre}</a> » (${rang + 1}/${pc.modeles.length})`}</nav>
    <header class="mm-entete">
      <p class="mm-surtitre">${m.famille_libelle}</p>
      <h1>${m.titre}</h1>
      <p class="mm-accroche">${m.accroche}</p>
      <nav class="mm-sommaire" aria-label="Rubriques">${RUBRIQUES.map(([k, n, t]) => html`<a href=${`#rub-${k}`}><span>${n}</span>${t}</a>`)}</nav>
    </header>
    <section id="rub-introduction" class="mm-rub mm-intro"><${Html} contenu=${m.introduction} /></section>
    <section id="rub-explication" class="mm-rub"><h2><span>2</span>Explication approfondie</h2><${Html} contenu=${m.explication} /></section>
    <section id="rub-illustration" class="mm-rub"><h2><span>3</span>Illustration</h2><${Illustration} ill=${m.illustration} /></section>
    <section id="rub-exemples" class="mm-rub mm-deux"><div><h2><span>4</span>Au travail</h2><${Html} contenu=${m.exemple_professionnel} /></div>
      <div><h2><span>5</span>Au quotidien</h2><${Html} contenu=${m.exemple_quotidien} /></div></section>
    <section id="rub-experience" class="mm-rub mm-large"><h2><span>6</span>Expérience</h2><${Experience} exp=${m.experience} idModele=${m.id} /></section>
    <section id="rub-exercice" class="mm-rub"><h2><span>7–8</span>Exercice</h2><${Exercice} m=${m} key=${m.id} /></section>
    <section id="rub-limites" class="mm-rub mm-limites"><h2><span>9</span>Limites du modèle</h2>
      <ul>${m.limites.map((l) => html`<li dangerouslySetInnerHTML=${{ __html: l }}></li>`)}</ul></section>
    <section id="rub-associes" class="mm-rub"><h2><span>10</span>Concepts associés</h2>
      <ul class="mm-associes">${m.associes.map((a) => html`<li><a href=${lien(a.id)}>${a.titre}</a>${a.relation && html`<span>${a.relation}</span>`}</li>`)}</ul>
      <p class="mm-aide"><a href=${`#/modeles/carte?centre=${m.id}`}>Voir sur la carte des modèles</a></p></section>
    <section id="rub-sources" class="mm-rub mm-sources"><h2><span>11</span>Sources</h2>
      <ol>${m.sources.map((s) => html`<li id=${"ref-" + s.cle} dangerouslySetInnerHTML=${{ __html: s.html }}></li>`)}</ol>
      <p class="mm-aide">Sources réelles et vérifiables uniquement. Les exemples et les personnages sont fictifs.</p></section>
    ${pc && html`<nav class="mm-suite">
      ${rang > 0 ? html`<a href=${lien(pc.modeles[rang - 1])}>← Précédent</a>` : html`<span></span>`}
      ${rang + 1 < pc.modeles.length ? html`<a href=${lien(pc.modeles[rang + 1])}>Suivant →</a>` : html`<a href=${`#/modeles/parcours/${pc.id}`}>Fin du parcours</a>`}</nav>`}
  </article>`;
}

function Carte({ ctx, centre }) {
  const ref = useRef();
  useEffect(() => {
    let detruire = null;
    ctx.api.get("/api/modeles/carte").then((c) => { detruire = monterCarteModeles(ref.current, c, { centre, surSelection: (id) => ctx.naviguer(`modeles/${id}`) }); });
    return () => detruire?.();
  }, [centre]);
  return html`<section class="mm-carte-page">
    <p class="mm-aide">Chaque lien relie deux modèles qui s’éclairent mutuellement ; survolez-le pour lire la relation. Glissez les nœuds, cliquez pour ouvrir une fiche. La position n’a pas de sens en soi.</p>
    <div ref=${ref} class="mm-carte"></div></section>`;
}

function Accueil({ ctx, onglet, parcoursId, centre }) {
  const [d, setD] = useState(null);
  const [filtre, setFiltre] = useState("");
  useEffect(() => { ctx.api.get("/api/modeles").then(setD); }, []);
  if (!d) return html`<p class="mm-vide">Chargement…</p>`;
  const n = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const visibles = d.modeles.filter((m) => !filtre || n(m.titre + " " + m.accroche).includes(n(filtre)));
  const parFamille = Object.entries(d.familles).map(([k, lib]) => [k, lib, visibles.filter((m) => m.famille === k)]).filter((x) => x[2].length);
  const pc = parcoursId && d.parcours.find((p) => p.id === parcoursId);
  const titre = Object.fromEntries(d.modeles.map((m) => [m.id, m]));
  return html`<div class="mm-accueil">
    <header class="mm-entete">
      <p class="mm-surtitre">Bibliothèque interactive</p>
      <h1>Modèles mentaux</h1>
      <p class="mm-accroche">Des outils de pensée éprouvés, chacun avec une explication, des exemples, une expérience à manipuler, un exercice, ses limites et ses sources. Aucun modèle n’est vrai partout : chacun dit aussi où il cesse de marcher.</p>
      <nav class="mm-onglets">
        <a class=${onglet === "tous" ? "actif" : ""} href="#/modeles">Tous (${d.modeles.length})</a>
        <a class=${onglet === "carte" ? "actif" : ""} href="#/modeles/carte">Carte des relations</a>
        <a class=${onglet === "parcours" ? "actif" : ""} href="#/modeles/parcours">Parcours de découverte</a>
      </nav>
    </header>
    ${onglet === "tous" && html`
      <input class="mm-filtre" type="search" placeholder="Filtrer…" value=${filtre} onInput=${(e) => setFiltre(e.target.value)} aria-label="Filtrer les modèles" />
      ${parFamille.map(([k, lib, ms]) => html`<section class="mm-famille"><h2>${lib}</h2>
        <ul class="mm-cartes">${ms.map((m) => html`<li><a href=${`#/modeles/${m.id}`} class=${`mm-carte-modele fam-${m.famille}`}>
          <span class="mm-cm-titre">${m.titre}</span><span class="mm-cm-accroche">${m.accroche}</span>
          ${m.niveau_experience === "riche" && html`<span class="mm-cm-badge">expérience approfondie</span>`}</a></li>`)}</ul></section>`)}`}
    ${onglet === "carte" && html`<${Carte} ctx=${ctx} centre=${centre} />`}
    ${onglet === "parcours" && !pc && html`<ul class="mm-parcours">${d.parcours.map((p) => html`<li><a href=${`#/modeles/parcours/${p.id}`}>
        <span class="mm-p-titre">${p.titre}</span><span class="mm-p-desc">${p.description}</span><span class="mm-aide">${p.modeles.length} modèles</span></a></li>`)}</ul>`}
    ${onglet === "parcours" && pc && html`<section class="mm-parcours-detail"><h2>${pc.titre}</h2><p>${pc.description}</p>
        <ol>${pc.modeles.map((mid) => html`<li><a href=${`#/modeles/${mid}?parcours=${pc.id}`}>${titre[mid]?.titre || mid}</a> <span class="mm-aide">${titre[mid]?.accroche || ""}</span></li>`)}</ol>
        <a class="mm-bouton" href=${`#/modeles/${pc.modeles[0]}?parcours=${pc.id}`}>Commencer le parcours</a></section>`}
  </div>`;
}

function App({ ctx }) {
  const [s0, s1] = ctx.route.segments;
  const req = ctx.route.requete;
  if (!s0) return html`<${Accueil} ctx=${ctx} onglet="tous" />`;
  if (s0 === "carte") return html`<${Accueil} ctx=${ctx} onglet="carte" centre=${req.get("centre")} />`;
  if (s0 === "parcours") return html`<${Accueil} ctx=${ctx} onglet="parcours" parcoursId=${s1} />`;
  return html`<${Fiche} ctx=${ctx} id=${s0} parcoursId=${req.get("parcours")} key=${s0} />`;
}

export function monter(racine, ctx) {
  chargerStyle();
  const conteneur = document.createElement("div");
  conteneur.className = "mm-module";
  racine.append(conteneur);
  render(html`<${App} ctx=${ctx} />`, conteneur);
  return () => render(null, conteneur);
}
