// Vitrine du design system v1 « Carnet-atlas » (route #/design).
// Sert de référence vivante aux autres modules. Données fictives générées (graine 42).
import { render } from "preact";
import { useState, useEffect, useRef } from "preact/hooks";
import {
  html, Page, EnTete, Panneau, Curseur, ChampTexte, Selecteur, Onglets, BadgeStatut, BlocHypotheses,
  Prediction, Bouton, Note, RappelCausalite, LegendeStatuts, Chiffre, Fourchette, ORDRE_STATUTS,
} from "@ui/composants.js";
import * as G from "@ui/graphiques.js";

// Générateur pseudo-aléatoire reproductible (mulberry32) — démonstration seulement.
function alea(graine) { let a = graine >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function normale(r) { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); }

function donneesDemo(part) {
  const r = alea(42);
  const valeurs = Array.from({ length: 4000 }, () => Math.max(0, 180 + part * 1.2 + 55 * normale(r) + 30 * Math.abs(normale(r))));
  const points = Array.from({ length: 13 }, (_, m) => { const c = 18 * m * (0.6 + part / 100), s = 6 * Math.sqrt(m + 0.01) * 4; return { x: m, p05: c - 1.64 * s, p25: c - 0.67 * s, p50: c, p75: c + 0.67 * s, p95: c + 1.64 * s }; });
  return { valeurs, points };
}

function Graphe({ fn, donnees, options }) {
  const ref = useRef(null), inst = useRef(null);
  useEffect(() => { inst.current = fn(ref.current, donnees, options); return () => inst.current && inst.current.detruire(); }, []);
  useEffect(() => { inst.current && inst.current.maj(donnees, options); }, [donnees, options]);
  return html`<div ref=${ref}></div>`;
}

// ───────── Grammaire des futurs (démonstration, données fictives) ─────────
const quantileTri = (t, p) => t[Math.min(t.length - 1, Math.max(0, Math.round(p * (t.length - 1))))];
function wilson(k, n, z = 1.96) { const p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, e = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d; return [c - e, c + e]; }
function resume(valeurs, seuil) {
  const t = Float64Array.from(valeurs).sort(), k = valeurs.filter((v) => v >= seuil).length, [bas, haut] = wilson(k, valeurs.length);
  return { t, p10: quantileTri(t, 0.1), p50: quantileTri(t, 0.5), p90: quantileTri(t, 0.9), p: k / valeurs.length, bas, haut };
}
function Futurs({ valeurs }) {
  const SEUIL = 200;
  const [fausse, setFausse] = useState(false);
  const alt = useRef(null);
  if (!alt.current) { const r = alea(7); alt.current = valeurs.map((v) => Math.max(0, v - 44 - 18 * Math.abs(normale(r)))); }
  const ref = resume(valeurs, SEUIL), var_ = resume(alt.current, SEUIL), cur = fausse ? var_ : ref;
  const opts = { unite: "h", axeX: "heures de projet livrées à 12 mois", libelle: "futurs simulés", quantiles: [0.1, 0.5, 0.9],
    seuil: { x: SEUIL, reussite: "au-dessus", libelle: "objectif atteint (≥ 200 h)" },
    ...(fausse ? { comparaison: { valeurs: alt.current, libelle: "si « les imprévus restent rares » était fausse" } } : {}) };
  return html`<div class="vitrine-grille">
    <${Panneau} titre="La question, puis la réponse" meta="fictif · Inès, 12 mois · graine 42" classe="vitrine-large" variante="filet">
      <div class="vitrine-futurs-tete">
        <${Fourchette} libelle=${fausse ? "Heures de projet · si l'hypothèse était fausse" : "Heures de projet livrées à 12 mois"} p10=${cur.p10} p50=${cur.p50} p90=${cur.p90} unite="h"
          phrase=${fausse ? `8 futurs sur 10 entre ${Math.round(cur.p10)} et ${Math.round(cur.p90)} h — contre ${Math.round(ref.p10)} à ${Math.round(ref.p90)} h si l'hypothèse tient.` : undefined} />
        <div class="dl-fourchette">
          <span class="libelle">Objectif atteint (≥ 200 h)</span>
          <div class="trois" style="grid-template-columns:auto"><span><b>${Math.round(cur.p * 100)} futurs sur 100</b>
            <small>intervalle de tirage : ${Math.round(cur.bas * 100)} à ${Math.round(cur.haut * 100)} (erreur de simulation seulement)${fausse ? ` · référence : ${Math.round(ref.p * 100)} sur 100` : ""}</small></span></div>
          <p class="phrase">Cet intervalle ne mesure pas l'incertitude sur le modèle : pour elle, voir « si une hypothèse était fausse ».</p>
        </div>
      </div>
      <label class="vitrine-bascule"><input type="checkbox" checked=${fausse} onChange=${(e) => setFausse(e.target.checked)} />
        Et si l'hypothèse « les imprévus restent rares » <em>(intuition)</em> était fausse ?</label>
    </${Panneau}>
    <${Panneau} titre="histogramme + seuil + comparaison" meta="échec hachuré, variante en contour">
      <${Graphe} fn=${G.histogramme} donnees=${{ valeurs }} options=${opts} /></${Panneau}>
    <${Panneau} titre="frequences" meta="cent futurs, zone d'incertitude visible">
      <${Graphe} fn=${G.frequences} donnees=${{ p: cur.p, bas: Math.max(0, cur.p - 0.06), haut: Math.min(1, cur.p + 0.06) }}
        options=${{ libelleReussite: "objectif atteint", libelleEchec: "objectif manqué", titre: "Cent futurs d'Inès" }} />
      <p class="meta">Démonstration : l'intervalle est élargi à ± 6 points pour montrer la zone pointillée ; le module affichera celui que fournit le calcul.</p></${Panneau}>
    <${Panneau} titre="ecarts" meta="robustesse : chaque hypothèse fragile, renversée">
      <${Graphe} fn=${G.ecarts} donnees=${{ reference: ref.p, seuil: 0.5, lignes: [
        { nom: "Les imprévus restent rares", valeur: var_.p, bascule: (var_.p >= 0.5) !== (ref.p >= 0.5) },
        { nom: "La fatigue se récupère le week-end", valeur: Math.max(0, ref.p - 0.11) },
        { nom: "Deux projets à la fois suffisent", valeur: Math.min(1, ref.p + 0.05) },
        { nom: "L'anglais progresse au rythme prévu", valeur: Math.max(0, ref.p - 0.03) }] }}
        options=${{ libelleReference: "référence", margeGauche: 230 }} /></${Panneau}>
    <${Panneau} titre="Règles de la grammaire des futurs" variante="retrait">
      <ul class="vitrine-regles-futurs">
        <li>Jamais une médiane seule : toujours P10, P50 et P90, au même corps.</li>
        <li>Une probabilité s'écrit en fréquence : « 63 futurs sur 100 », et non « 63,4 % ».</li>
        <li>Deux incertitudes, deux formes : l'erreur de tirage (intervalle) et le doute sur le modèle (écarts, bascule).</li>
        <li>L'échec se lit sans couleur : hachures et libellé « échec ».</li>
        <li>« Et si c'était faux ? » superpose la variante en contour, sans effacer la référence.</li>
        <li>Prédire avant de voir : la fourchette s'affiche après la prédiction de l'utilisateur.</li>
      </ul></${Panneau}>
  </div>`;
}

const Nuancier = ({ noms }) => html`<div class="vitrine-nuancier">${noms.map((n) => html`
  <div><span style=${`background:var(--${n})`}></span><code>--${n}</code></div>`)}</div>`;

function Vitrine() {
  const [onglet, setOnglet] = useState("fondations");
  const [part, setPart] = useState(40);
  const [texte, setTexte] = useState("Inès pense qu'une heure d'apprentissage de plus par jour l'aidera à livrer plus de projets.");
  const [choix, setChoix] = useState("hypothese");
  const d = donneesDemo(part);
  return html`<${Page}>
    <${EnTete} surtitre="Design system v1 · Carnet-atlas" titre="Le carnet, l'atlas et le laboratoire"
      chapeau="Une interface calme pour penser longtemps : la réflexion s'écrit en serif, l'interface parle en sans, les chiffres en mono. Chaque incertitude a une forme, pas seulement une couleur."
      actions=${html`<${Bouton} variante="secondaire" href="/web/design/planches/index.html">Voir les planches d'exploration</${Bouton}>`} />
    <${Onglets} actif=${onglet} surChangement=${setOnglet} onglets=${[
      { id: "fondations", libelle: "Fondations" }, { id: "composants", libelle: "Composants" },
      { id: "graphiques", libelle: "Graphiques" }, { id: "futurs", libelle: "Futurs" }, { id: "regles", libelle: "Règles d'usage" }]} />
    ${onglet === "futurs" && html`<${Futurs} valeurs=${d.valeurs} />`}

    ${onglet === "fondations" && html`<div class="vitrine-grille">
      <${Panneau} titre="Papier et encre" meta="jetons.css">
        <${Nuancier} noms=${["fond", "surface", "surface-2", "trait", "encre", "encre-2", "encre-3"]} />
        <${Nuancier} noms=${["accent", "accent-2", "positif", "negatif", "alerte"]} />
        <p class="meta">L'encre bleue (<code>--accent</code>) signale ce qui se manipule ; la brique (<code>--accent-2</code>) annote. Aucune couleur ne désigne une « bonne » option.</p>
      </${Panneau}>
      <${Panneau} titre="Statuts épistémiques" meta="teinte + forme + trait">
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px">${ORDRE_STATUTS.map((s) => html`<${BadgeStatut} statut=${s} />`)}</div>
        <${LegendeStatuts} />
        <p class="meta" style="margin-top:12px">Lisible en niveaux de gris et pour les daltoniens : chaque statut a son glyphe (■ ● ◇ ○) et son trait (plein, tireté, pointillé).</p>
      </${Panneau}>
      <${Panneau} titre="Typographie" classe="vitrine-large">
        <div class="vitrine-typo">
          <div><span class="meta">Titre · Newsreader 42</span><h1 style="margin:4px 0">Comprendre avant de choisir</h1></div>
          <div><span class="meta">Chapeau · Newsreader italique 22</span><p class="chapeau">Une décision fragile se reconnaît à l'hypothèse dont elle dépend le plus.</p></div>
          <div class="prose"><span class="meta">Prose · Newsreader 18 / 1,6 · 66 caractères par ligne</span><p>Inès suppose que chaque heure d'apprentissage augmente sa compétence, et que la compétence accélère ses projets. Ce lien est plausible ; il est aussi le seul qu'elle a observé. Le lien de la fatigue vers les projets n'est, à ce stade, qu'une intuition.</p></div>
          <div><span class="meta">Interface · IBM Plex Sans 15</span><p>Part du temps consacrée à l'apprentissage, horizon de 12 mois.</p>
            <span class="meta">Chiffres · IBM Plex Mono, tabulaires</span><p class="chiffre">212,4 h · P10 118 · P90 344 · graine 12345</p>
            <span class="surtitre">Surtitre · repère de lecture</span></div>
        </div>
      </${Panneau}>
      <${Panneau} titre="Séries de graphiques" meta="ordre fixe, validé daltonisme">
        <${Nuancier} noms=${["serie-1", "serie-2", "serie-3", "serie-4", "serie-5", "serie-6"]} />
        <p class="meta">La couleur suit l'entité, jamais son rang. Toujours doublée d'une étiquette directe ou d'un motif de trait.</p>
      </${Panneau}>
      <${Panneau} titre="Espaces, rayons, profondeur">
        <div class="vitrine-espaces">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => html`<div><span style=${`width:var(--e-${i})`}></span><code>--e-${i}</code></div>`)}</div>
        <div style="display:flex;gap:16px;margin-top:16px"><div class="vitrine-ombre" style="box-shadow:var(--ombre-1)">--ombre-1</div><div class="vitrine-ombre" style="box-shadow:var(--ombre-2)">--ombre-2</div></div>
      </${Panneau}>
    </div>`}

    ${onglet === "composants" && html`<div class="vitrine-grille">
      <${Panneau} titre="Champs">
        <${ChampTexte} libelle="Hypothèse" multiligne valeur=${texte} surChangement=${setTexte} aide="Écrivez-la comme une affirmation testable." />
        <${Selecteur} libelle="Statut" valeur=${choix} surChangement=${setChoix} options=${ORDRE_STATUTS.slice(0, 4).map((s) => ({ valeur: s, libelle: { fait: "Fait établi", observation: "Observation", hypothese: "Hypothèse", intuition: "Intuition" }[s] }))} />
        <div style="margin-bottom:16px"><${BadgeStatut} statut=${choix} confiance="moyenne" /></div>
        <${Curseur} libelle="Part du temps en apprentissage" valeur=${part} min=${0} max=${100} unite="%" surChangement=${setPart} aide="Faites glisser : les graphiques de l'onglet suivant suivent." />
      </${Panneau}>
      <${Panneau} titre="Boutons et notes">
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">
          <${Bouton}>Lancer la simulation</${Bouton}><${Bouton} variante="secondaire">Comparer</${Bouton}><${Bouton} variante="discret">Annuler</${Bouton}><${Bouton} petit variante="secondaire">Petit</${Bouton}>
        </div>
        <${Note} titre="Repère.">Une contrainte est éliminatoire ; un poids est une préférence.</${Note}>
        <${Note} type="attention" titre="Attention.">Cette estimation repose sur une seule observation.</${Note}>
        <${RappelCausalite} />
      </${Panneau}>
      <${Panneau} titre="Chiffres avec incertitude">
        <div style="display:flex;gap:40px;flex-wrap:wrap"><${Chiffre} libelle="Médiane" valeur=${212} bas=${118} haut=${344} unite="h" /><${Chiffre} libelle="Probabilité" valeur=${"62 %"} /></div>
      </${Panneau}>
      <${Panneau} titre="Prédiction avant résultat">
        <${Prediction} question="Selon vous, combien d'heures de projet Inès livrera-t-elle en 12 mois (médiane) ?" min=${0} max=${500} pas=${10} unite="h" valeurInitiale=${250} valeurReelle=${212}>
          <p class="meta">Le résultat s'affiche ici, avec ses hypothèses.</p>
        </${Prediction}>
      </${Panneau}>
      <${Panneau} titre="Hypothèses et limites d'un calcul" classe="vitrine-large" variante="filet">
        <${BlocHypotheses} reponse=${{ hypotheses: ["La fatigue croît linéairement avec les heures au-delà de 6 h par jour.", "Les projets ne se chevauchent pas."], limites: ["Modèle à un seul individu, sans aléas extérieurs.", "Distribution de la fatigue choisie à dire d'expert."], avertissements: ["Le lien fatigue → projets est une intuition."], graine: 12345, tirages: 10000, maillon_faible: { ref: "l3", libelle: "Fatigue → projets", statut: "intuition" } }} />
      </${Panneau}>
    </div>`}

    ${onglet === "graphiques" && html`<div class="vitrine-grille">
      <${Panneau} titre="histogramme" meta="données fictives · graine 42"><${Graphe} fn=${G.histogramme} donnees=${{ valeurs: d.valeurs }} options=${{ unite: "h", axeX: "heures de projet livrées à 12 mois", titre: "Distribution simulée" }} /></${Panneau}>
      <${Panneau} titre="bandes" meta="quantiles dans le temps"><${Graphe} fn=${G.bandes} donnees=${{ points: d.points }} options=${{ axeX: "mois", axeY: "heures cumulées", unite: "h" }} /></${Panneau}>
      <${Panneau} titre="courbes" meta="une seule échelle"><${Graphe} fn=${G.courbes} donnees=${{ series: ["Apprentissage d'abord", "Projets d'abord", "Alternance"].map((nom, i) => ({ nom, points: Array.from({ length: 13 }, (_, m) => ({ x: m, y: [8, 14, 11][i] * m + [0.9, -0.2, 0.3][i] * m * m + (i === 1 ? 20 : 0) })) })) }} options=${{ axeX: "mois", axeY: "compétence (indice fictif)" }} /></${Panneau}>
      <${Panneau} titre="tornade" meta="sensibilité"><${Graphe} fn=${G.tornade} donnees=${{ base: 212, barres: [{ nom: "Seuil de fatigue", bas: 150, haut: 260 }, { nom: "Vitesse d'apprentissage", bas: 180, haut: 250 }, { nom: "Taille des projets", bas: 230, haut: 195 }, { nom: "Jours disponibles", bas: 200, haut: 222 }] }} options=${{ unite: "h" }} /></${Panneau}>
      <${Panneau} titre="nuage" meta="effort / valeur, fictif"><${Graphe} fn=${G.nuage} donnees=${{ points: [["Cours du soir", 3, 6, "apprentissage"], ["Projet client", 7, 8, "projet"], ["Lecture", 2, 3, "apprentissage"], ["Prototype", 5, 7, "projet"], ["Mentorat", 4, 5, "apprentissage"], ["Refonte", 8, 5, "projet"]].map(([libelle, x, y, groupe]) => ({ libelle, x, y, groupe })) }} options=${{ axeX: "effort (jours)", axeY: "valeur perçue", groupes: ["apprentissage", "projet"] }} /></${Panneau}>
      <${Panneau} titre="repartition" meta="parts d'un tout, ordre de saisie"><${Graphe} fn=${G.repartition} donnees=${{ parts: [{ nom: "Apprentissage", valeur: part }, { nom: "Projets", valeur: 100 - part - 10 }, { nom: "Repos", valeur: 10 }] }} options=${{ unite: "%" }} /></${Panneau}>
    </div>`}

    ${onglet === "regles" && html`<div class="prose vitrine-regles">
      <h2>Règles d'usage</h2>
      <p><strong>Une page, une question.</strong> L'en-tête dit ce que l'on cherche à comprendre ; le reste s'ordonne sous lui. Pas de mur de panneaux identiques : alterner feuille (<code>Panneau</code>), filet (<code>variante="filet"</code>) et prose.</p>
      <p><strong>Serif pour penser, sans pour agir, mono pour compter.</strong> Descriptions, hypothèses, journal : <code>.prose</code>. Contrôles et libellés : police d'interface. Nombres : <code>.chiffre</code>.</p>
      <p><strong>L'incertitude a une forme.</strong> Toujours <code>BadgeStatut</code> ou <code>GlypheStatut</code>, jamais une couleur seule. Un résultat de calcul s'accompagne de <code>BlocHypotheses</code>.</p>
      <p><strong>Neutralité.</strong> Ordre de saisie ou alphabétique ; pas de vert « gagnant » ; <code>--positif</code> et <code>--negatif</code> décrivent un sens d'effet, pas un jugement.</p>
      <p><strong>Prédire avant de voir.</strong> Dans les expériences, <code>Prediction</code> précède le résultat.</p>
      <p><strong>Mouvement utile seulement.</strong> Transitions de 120 à 240 ms pour suivre un changement ; rien ne bouge pour décorer ; <code>prefers-reduced-motion</code> respecté.</p>
    </div>`}
  </${Page}>`;
}

const STYLE = `
.vitrine-grille { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--e-5); }
.vitrine-grille .dl-panneau + .dl-panneau { margin-top:0; }
.vitrine-large { grid-column:1/-1; }
.vitrine-futurs-tete { display:grid; grid-template-columns:minmax(0,1.2fr) minmax(0,1fr); gap:var(--e-7); align-items:start; }
.vitrine-bascule { display:flex; gap:var(--e-2); align-items:center; margin-top:var(--e-5); font-size:var(--taille-2); cursor:pointer; }
.vitrine-bascule input { width:18px; height:18px; accent-color:var(--accent); }
.vitrine-regles-futurs { margin:0; padding-left:1.1em; display:grid; gap:var(--e-2); }
@media (max-width: 1100px) { .vitrine-futurs-tete { grid-template-columns:1fr; gap:var(--e-5); } }
.vitrine-nuancier { display:grid; grid-template-columns:repeat(auto-fill,minmax(112px,1fr)); gap:var(--e-3); margin-bottom:var(--e-4); }
.vitrine-nuancier div { display:grid; gap:4px; font-size:11.5px; }
.vitrine-nuancier span { height:40px; border:1px solid var(--trait); border-radius:var(--r-1); }
.vitrine-typo { display:grid; grid-template-columns:1.2fr 1fr; gap:var(--e-5) var(--e-7); }
.vitrine-espaces { display:grid; gap:6px; } .vitrine-espaces div { display:flex; gap:12px; align-items:center; font-size:11.5px; }
.vitrine-espaces span { height:10px; background:var(--accent-2); opacity:.7; display:inline-block; }
.vitrine-ombre { padding:16px 20px; background:var(--surface); border-radius:var(--r-2); font-family:var(--police-mono); font-size:12px; }
.vitrine-regles h2 { margin-top:0; }
@media (max-width: 980px) { .vitrine-grille, .vitrine-typo { grid-template-columns:1fr; } }
`;

export function monter(racine) {
  const style = document.createElement("style"); style.textContent = STYLE; document.head.appendChild(style);
  render(html`<${Vitrine} />`, racine);
  return () => { render(null, racine); style.remove(); };
}
