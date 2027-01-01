// Éléments communs au Decision Studio et au Strategy Lab.
// Les composants de base viennent du design system (web/ui/composants.js) ; ce fichier
// n'ajoute que des adaptateurs propres au Studio et au Strategy Lab.
import { html, BlocHypotheses, Note, Onglets as OngletsDS, Bouton, BadgeStatut } from "@ui/composants.js";
import { couleurSerie } from "@ui/graphiques.js";

export { html, Bouton, BadgeStatut };

export const nf = (v, dec = 2) =>
  v === null || v === undefined || Number.isNaN(v) ? "—"
    : Number(v).toLocaleString("fr-FR", { maximumFractionDigits: dec, minimumFractionDigits: 0 });
export const pc = (v, dec = 0) => (v === null || v === undefined ? "—" : (100 * v).toLocaleString("fr-FR", { maximumFractionDigits: dec }) + " %");

export const copie = (x) => JSON.parse(JSON.stringify(x));

/** Hypothèses, limites, avertissements, graine (CONTRATS §2), repliables, rendus par le design system. */
export function Hypotheses({ r, titre = "Hypothèses et limites de ce calcul", ouvert = false }) {
  if (!r) return null;
  return html`<details class="studio-hyp" open=${ouvert}>
    <summary>${titre}</summary>
    <${BlocHypotheses} reponse=${r} />
  </details>`;
}

/** Avertissements : une seule Note ; au-delà d'un, une liste à puces (pas de pile de Notes). */
export function Avertissements({ liste, titre }) {
  if (!liste || !liste.length) return null;
  if (liste.length === 1) return html`<${Note} type="attention" titre=${titre}>${liste[0]}</${Note}>`;
  return html`<${Note} type="attention" titre=${titre || `${liste.length} points d'attention`}>
    <ul class="studio-liste-alertes">${liste.map((a) => html`<li>${a}</li>`)}</ul></${Note}>`;
}

/** Liste de textes modifiable. */
export function ListeTextes({ valeurs = [], changer, placeholder = "" }) {
  return html`<ul class="studio-liste-edit" style="list-style:none;padding:0;margin:0">
    ${valeurs.map((v, k) => html`<li>
      <input value=${v} placeholder=${placeholder} onChange=${(e) => { const n = [...valeurs]; n[k] = e.target.value; changer(n); }} />
      <${Bouton} variante="discret" petit titre="Retirer" surClic=${() => changer(valeurs.filter((_, i) => i !== k))}>×</${Bouton}>
    </li>`)}
    <li><${Bouton} variante="discret" petit surClic=${() => changer([...valeurs, ""])}>+ ajouter</${Bouton}></li>
  </ul>`;
}

/** Couleur de série neutre pour l'option d'indice k (ordre de saisie, jamais « la meilleure »). */
export const serie = (k) => couleurSerie(k);

/** Adaptateur : onglets [[id, libellé]] → Onglets du design system. */
export function Onglets({ onglets, actif, choisir }) {
  return html`<${OngletsDS} onglets=${onglets.map(([id, libelle]) => ({ id, libelle }))} actif=${actif} surChangement=${choisir} />`;
}

// ───────── Dossiers (CONTRATS §3) ─────────
/** Crée un document de `genre` rattaché au dossier (champ `dossier` + lien côté dossier). Renvoie son id. */
export async function creerRattache(api, genre, contenu, dossier) {
  const doc = await api.post(`/api/documents/${genre}`, { ...contenu, dossier: dossier || null });
  if (dossier) await api.post(`/api/dossiers/${encodeURIComponent(dossier)}/liens`, { genre, id: doc.id });
  return doc.id;
}

/** Lien de retour vers le dossier d'un document (rien si le document n'est rattaché à aucun dossier). */
export function RetourDossier({ dossier }) {
  if (!dossier) return null;
  return html`<${Bouton} variante="discret" href=${"#/dossiers/" + encodeURIComponent(dossier)}>← Retour au dossier</${Bouton}>`;
}
