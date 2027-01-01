// Decision Lab — composants partagés du design system v1 « Carnet-atlas ».
// Propriété : direction artistique. Contrat : docs/contrats/CONTRATS.md §7.
// Styles : web/design/composants.css (chargé par la coquille).
// Usage :  import { html, Page, Bouton } from "@ui/composants.js";
import { h, Fragment } from "preact";
import { useState, useId } from "preact/hooks";
import htm from "htm";

export const html = htm.bind(h);
export { h, Fragment };

// ───────── Statuts épistémiques (CONTRATS §2) ─────────
// Chaque statut a une teinte, un glyphe (forme) et un trait : jamais la couleur seule.
export const STATUTS = {
  fait:        { libelle: "Fait établi",          court: "Fait",        glyphe: "carre-plein",  trait: null },
  observation: { libelle: "Observation",          court: "Observation", glyphe: "rond-plein",   trait: null },
  hypothese:   { libelle: "Hypothèse",            court: "Hypothèse",   glyphe: "losange",      trait: "6 4" },
  intuition:   { libelle: "Intuition",            court: "Intuition",   glyphe: "rond-pointille", trait: "1.5 4" },
  demontre:    { libelle: "Relation démontrée",   court: "Démontrée",   glyphe: "trait-plein",  trait: null },
  incertain:   { libelle: "Relation incertaine",  court: "Incertaine",  glyphe: "trait-tirete", trait: "6 5" },
};
export const ORDRE_STATUTS = ["fait", "observation", "hypothese", "intuition", "demontre", "incertain"];
export const CONFIANCES = { faible: "confiance faible", moyenne: "confiance moyenne", forte: "confiance forte" };
export const couleurStatut = (s) => `var(--st-${STATUTS[s] ? s : "incertain"})`;

/** Glyphe SVG d'un statut (12 px par défaut). */
export function GlypheStatut({ statut, taille = 12 }) {
  const t = taille, m = t / 2, c = "currentColor";
  const g = (STATUTS[statut] || STATUTS.incertain).glyphe;
  const formes = {
    "carre-plein": html`<rect x="1" y="1" width=${t - 2} height=${t - 2} fill=${c} />`,
    "rond-plein": html`<circle cx=${m} cy=${m} r=${m - 1} fill=${c} />`,
    "losange": html`<path d="M${m} 1 L${t - 1} ${m} L${m} ${t - 1} L1 ${m} Z" fill="none" stroke=${c} stroke-width="1.6" />`,
    "rond-pointille": html`<circle cx=${m} cy=${m} r=${m - 1.5} fill="none" stroke=${c} stroke-width="1.6" stroke-dasharray="1.6 2" />`,
    "trait-plein": html`<line x1="0" y1=${m} x2=${t} y2=${m} stroke=${c} stroke-width="2.6" />`,
    "trait-tirete": html`<line x1="0" y1=${m} x2=${t} y2=${m} stroke=${c} stroke-width="1.5" stroke-dasharray="3 2.5" />`,
  };
  const larg = g.startsWith("trait") ? t * 1.6 : t;
  return html`<svg width=${larg} height=${t} viewBox=${`0 0 ${larg} ${t}`} aria-hidden="true">${g.startsWith("trait")
    ? html`<line x1="0" y1=${m} x2=${larg} y2=${m} stroke=${c} stroke-width=${g === "trait-plein" ? 2.6 : 1.5} stroke-dasharray=${g === "trait-plein" ? null : "3 2.5"} />`
    : formes[g]}</svg>`;
}

/** Badge de statut épistémique. props : statut, confiance?, compact?, titre? */
export function BadgeStatut({ statut, confiance, compact = false, titre }) {
  const s = STATUTS[statut] ? statut : null;
  const info = s ? STATUTS[s] : { libelle: "Statut non renseigné" };
  return html`<span class=${"dl-statut" + (compact ? " dl-statut--compact" : "")} data-statut=${s || "inconnu"}
      style=${`--c:${s ? couleurStatut(s) : "var(--encre-3)"}`} title=${titre || info.libelle + (confiance ? " · " + CONFIANCES[confiance] : "")}>
    ${s && html`<${GlypheStatut} statut=${s} taille=${10} />`}
    <span>${compact ? info.court || info.libelle : info.libelle}</span>
    ${confiance && !compact && html`<span class="confiance">· ${confiance}</span>`}
  </span>`;
}

/** Légende des statuts (tous, ou ceux listés). */
export function LegendeStatuts({ statuts = ORDRE_STATUTS }) {
  return html`<div class="dl-legende" role="list">${statuts.map((s) => html`
    <span role="listitem" style=${`color:${couleurStatut(s)}`}><${GlypheStatut} statut=${s} /><span style="color:var(--encre-2)">${STATUTS[s].libelle}</span></span>`)}</div>`;
}

// ───────── Mise en page ─────────
/** Page : conteneur principal. props : largeur "normale"|"large"|"lecture". */
export function Page({ largeur = "normale", children, classe = "" }) {
  const mod = largeur === "large" ? " dl-page--large" : largeur === "lecture" ? " dl-page--lecture" : "";
  return html`<main class=${"dl-page" + mod + (classe ? " " + classe : "")}>${children}</main>`;
}

/**
 * En-tête de page (un seul par page, juste sous <Page>). Toujours dans cet ordre :
 * surtitre (petites capitales brique), titre (h1), chapeau (italique), puis children.
 * Les actions se placent à droite sur grand écran, dessous sur écran étroit.
 *
 * @param {object} p
 * @param {string} p.titre       obligatoire — le h1 de la page (texte simple)
 * @param {string} [p.surtitre]  repère court : « Atelier · Decision Studio »
 * @param {string} [p.chapeau]   une ou deux phrases qui disent ce qu'on vient comprendre
 * @param {*}      [p.actions]   boutons (un vnode ou un tableau de <Bouton>)
 * @param {*}      [p.children]  contenu complémentaire sous le chapeau (rare)
 * Exemple : html`<${EnTete} surtitre="Atelier" titre="Dossiers" chapeau="…" actions=${html`<${Bouton}>Nouveau</${Bouton}>`} />`
 */
export function EnTete({ surtitre, titre, chapeau, actions, children }) {
  if (!titre) console.warn("EnTete : la prop « titre » est obligatoire.");
  const aActions = Array.isArray(actions) ? actions.length > 0 : !!actions;
  return html`<header class=${"dl-entete" + (aActions ? "" : " dl-entete--simple")}>
    <div>
      ${surtitre && html`<div class="surtitre">${surtitre}</div>`}
      <h1>${titre}</h1>
      ${chapeau && html`<p class="chapeau">${chapeau}</p>`}
      ${children}
    </div>
    ${aActions && html`<div class="dl-entete-actions">${actions}</div>`}
  </header>`;
}

/** Panneau : feuille posée. props : titre, meta, variante "feuille"|"filet"|"retrait", classe. */
export function Panneau({ titre, meta, variante = "feuille", classe = "", children, ...reste }) {
  const mod = variante === "filet" ? " dl-panneau--filet" : variante === "retrait" ? " dl-panneau--retrait" : "";
  return html`<section class=${"dl-panneau" + mod + (classe ? " " + classe : "")} ...${reste}>
    ${(titre || meta) && html`<div class="dl-panneau-tete">${titre && html`<h3>${titre}</h3>`}${meta && html`<span class="meta">${meta}</span>`}</div>`}
    ${children}
  </section>`;
}

// ───────── Champs ─────────
const fmtDefaut = (v) => (typeof v === "number" ? v.toLocaleString("fr-FR", { maximumFractionDigits: 3 }) : v);

/** Curseur. props : libelle, valeur, min, max, pas, unite, format(v), aide, surChangement(v). */
export function Curseur({ libelle, valeur, min = 0, max = 100, pas = 1, unite = "", format = fmtDefaut, aide, surChangement, desactive }) {
  const id = useId();
  const p = ((valeur - min) / (max - min || 1)) * 100;
  return html`<div class="dl-champ dl-curseur">
    <label class="dl-libelle" for=${id}><span>${libelle}</span><span class="valeur">${format(valeur)}${unite ? "\u202f" + unite : ""}</span></label>
    <input id=${id} type="range" min=${min} max=${max} step=${pas} value=${valeur} disabled=${desactive}
      style=${`--p:${p}%`} onInput=${(e) => surChangement && surChangement(Number(e.currentTarget.value))} />
    <div class="bornes" aria-hidden="true"><span>${format(min)}</span><span>${format(max)}</span></div>
    ${aide && html`<div class="aide">${aide}</div>`}
  </div>`;
}

/** Champ texte. props : libelle, valeur, surChangement(v), multiligne, type, placeholder, aide, lignes. */
export function ChampTexte({ libelle, valeur = "", surChangement, multiligne = false, type = "text", placeholder, aide, lignes = 4, ...reste }) {
  const id = useId();
  const commun = { id, class: "dl-saisie", value: valeur, placeholder, onInput: (e) => surChangement && surChangement(type === "number" ? Number(e.currentTarget.value) : e.currentTarget.value), ...reste };
  return html`<div class="dl-champ">
    ${libelle && html`<label class="dl-libelle" for=${id}><span>${libelle}</span></label>`}
    ${multiligne ? html`<textarea rows=${lignes} ...${commun}></textarea>` : html`<input type=${type} ...${commun} />`}
    ${aide && html`<div class="aide">${aide}</div>`}
  </div>`;
}

/** Sélecteur. props : libelle, valeur, options [{valeur, libelle}] ou ["a","b"], surChangement(v), aide. */
export function Selecteur({ libelle, valeur, options = [], surChangement, aide, ...reste }) {
  const id = useId();
  const opts = options.map((o) => (typeof o === "object" ? o : { valeur: o, libelle: String(o) }));
  return html`<div class="dl-champ">
    ${libelle && html`<label class="dl-libelle" for=${id}><span>${libelle}</span></label>`}
    <select id=${id} class="dl-saisie" value=${valeur ?? ""} onChange=${(e) => surChangement && surChangement(e.currentTarget.value)} ...${reste}>
      ${opts.map((o) => html`<option value=${o.valeur}>${o.libelle}</option>`)}
    </select>
    ${aide && html`<div class="aide">${aide}</div>`}
  </div>`;
}

/** Onglets. props : onglets [{id, libelle}], actif, surChangement(id). */
export function Onglets({ onglets = [], actif, surChangement }) {
  return html`<div class="dl-onglets" role="tablist">${onglets.map((o) => html`
    <button type="button" role="tab" class="dl-onglet" aria-selected=${o.id === actif ? "true" : "false"}
      onClick=${() => surChangement && surChangement(o.id)}>${o.libelle}</button>`)}</div>`;
}

/** Bouton. props : variante "principal"|"secondaire"|"discret", petit, surClic, href, desactive, type, titre. */
export function Bouton({ variante = "principal", petit = false, surClic, href, desactive, type = "button", titre, children }) {
  const cls = "dl-bouton" + (variante !== "principal" ? " dl-bouton--" + variante : "") + (petit ? " dl-bouton--petit" : "");
  if (href) return html`<a class=${cls} href=${href} title=${titre}>${children}</a>`;
  return html`<button type=${type} class=${cls} onClick=${surClic} disabled=${desactive} title=${titre}>${children}</button>`;
}

/** Note. props : type "info"|"attention"|"causalite", titre, children. */
export function Note({ type = "info", titre, children }) {
  const icones = { info: "i", attention: "!", causalite: "↝" };
  return html`<aside class=${"dl-note dl-note--" + type} role="note">
    <span class="icone" aria-hidden="true">${icones[type] || "·"}</span>
    <div>${titre && html`<strong>${titre}</strong> `}${children}</div>
  </aside>`;
}

/** Rappel permanent pour toute carte ou relation causale. */
export const RappelCausalite = () => html`<${Note} type="causalite" titre="Un lien dessiné n'est pas une preuve de causalité.">
  Il exprime une hypothèse ; son trait indique son degré d'étaiement, pas sa vérité.</${Note}>`;

/** Bloc hypothèses/limites. props : reponse (enveloppe CONTRATS §2) OU hypotheses, limites, avertissements, graine, tirages, maillon_faible. */
export function BlocHypotheses(props) {
  const r = props.reponse || props;
  const { hypotheses = [], limites = [], avertissements = [], graine, tirages, maillon_faible } = r;
  const liste = (titre, items, cls = "") => items && items.length ? html`<div class=${cls}><h4>${titre}</h4><ul>${items.map((x) => html`<li>${x}</li>`)}</ul></div>` : null;
  return html`<section class="dl-hypotheses" aria-label="Hypothèses et limites du calcul">
    ${liste("Hypothèses", hypotheses)}
    ${liste("Limites", limites)}
    ${liste("Avertissements", avertissements, "avertissement")}
    ${maillon_faible && html`<div class="maillon"><span>Maillon faible :</span> <strong>${maillon_faible.libelle || maillon_faible.ref}</strong>
      <${BadgeStatut} statut=${maillon_faible.statut} /> <span class="meta">la conclusion n'est pas plus solide que lui.</span></div>`}
    ${(graine != null || tirages != null) && html`<div class="tech">
      ${graine != null && html`<span>graine ${graine}</span>`}${tirages != null && html`<span>${Number(tirages).toLocaleString("fr-FR")} tirages</span>`}
      <span>résultat reproductible avec la même graine</span></div>`}
  </section>`;
}

/** Chiffre avec intervalle. props : libelle, valeur, bas, haut, unite, format. */
export function Chiffre({ libelle, valeur, bas, haut, unite = "", format = fmtDefaut }) {
  const u = unite ? "\u202f" + unite : "";
  return html`<div class="dl-chiffre">
    ${libelle && html`<span class="libelle">${libelle}</span>`}
    <span class="valeur">${format(valeur)}${u}</span>
    ${bas != null && haut != null && html`<span class="intervalle">de ${format(bas)} à ${format(haut)}${u}</span>`}
  </div>`;
}

/**
 * Fourchette : P10, P50 et P90 au même corps, pour que l'incertitude soit aussi visible que la médiane.
 * props : libelle, p10, p50, p90, unite, format, phrase (par défaut « 8 futurs sur 10 entre … et … »).
 * La règle place la médiane à sa position réelle entre les bornes (une asymétrie se voit).
 */
const fmtAdaptatif = (v) => (typeof v === "number" ? v.toLocaleString("fr-FR", { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2 }) : v);
export function Fourchette({ libelle, p10, p50, p90, unite = "", format = fmtAdaptatif, phrase }) {
  const u = unite ? "\u202f" + unite : "";
  const pos = p90 > p10 ? Math.max(0, Math.min(100, ((p50 - p10) / (p90 - p10)) * 100)) : 50;
  return html`<div class="dl-fourchette">
    ${libelle && html`<span class="libelle">${libelle}</span>`}
    <div class="trois">
      <span><b>${format(p10)}${u}</b><small>1 futur sur 10 en dessous</small></span>
      <span><b>${format(p50)}${u}</b><small>médiane</small></span>
      <span><b>${format(p90)}${u}</b><small>1 futur sur 10 au-dessus</small></span>
    </div>
    <div class="regle" aria-hidden="true"><i style="left:0"></i><i style=${"left:" + pos + "%"}></i><i style="left:100%"></i></div>
    <p class="phrase">${phrase || `8 futurs simulés sur 10 tombent entre ${format(p10)} et ${format(p90)}${u}.`}</p>
  </div>`;
}

/**
 * Prédiction : l'utilisateur s'engage sur une estimation AVANT de voir le résultat.
 * props : question, min, max, pas, unite, valeurInitiale, surPrediction(v) (peut être async),
 *         valeurReelle (nombre, connu après calcul), children (révélé après engagement), format.
 */
export function Prediction({ question, min = 0, max = 100, pas = 1, unite = "", valeurInitiale, surPrediction, valeurReelle, format = fmtDefaut, children }) {
  const [v, setV] = useState(valeurInitiale ?? (min + max) / 2);
  const [engage, setEngage] = useState(false);
  const ecart = engage && valeurReelle != null ? valeurReelle - v : null;
  return html`<section class="dl-prediction">
    <div class="surtitre">Avant de regarder</div>
    <p class="question">${question}</p>
    ${!engage ? html`<div class="saisie">
        <${Curseur} libelle="Mon estimation" valeur=${v} min=${min} max=${max} pas=${pas} unite=${unite} format=${format} surChangement=${setV} />
        <${Bouton} surClic=${async () => { setEngage(true); if (surPrediction) await surPrediction(v); }}>Je m'engage sur ${format(v)}${unite ? "\u202f" + unite : ""}</${Bouton}>
      </div>
      <p class="verrou">Le résultat reste masqué tant que vous n'avez pas noté votre estimation.</p>`
    : html`<div class="ecart">
        <span class="meta">Mon estimation<b>${format(v)}${unite ? "\u202f" + unite : ""}</b></span>
        ${valeurReelle != null && html`<span class="meta">Résultat<b>${format(valeurReelle)}${unite ? "\u202f" + unite : ""}</b></span>
        <span class="meta">Écart<b>${ecart > 0 ? "+" : ""}${format(ecart)}</b></span>`}
      </div>
      <div style="margin-top:var(--e-4)">${children}</div>`}
  </section>`;
}

// ───────── Thème ─────────
export function themeActuel() { return document.documentElement.dataset.theme === "sombre" ? "sombre" : "clair"; }
export function appliquerTheme(t) {
  if (t === "sombre") document.documentElement.dataset.theme = "sombre";
  else delete document.documentElement.dataset.theme;
  try { localStorage.setItem("dl-theme", t); } catch {}
  window.dispatchEvent(new CustomEvent("dl-theme", { detail: t }));
}
