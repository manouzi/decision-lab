// Outils communs aux modules Dossiers et Journal (propriété : architecture).
// Utilise les jetons du design system (CONTRATS §7) ; l'apparence suit le design system.
import { h } from "preact";
import htm from "htm";

export const html = htm.bind(h);

// Feuille de style propre au module, chargée une seule fois.
export function feuille(href) {
  if (document.querySelector(`link[data-feuille="${href}"]`)) return;
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = href;
  l.dataset.feuille = href;
  document.head.appendChild(l);
}

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
export function dateCourte(iso) {
  if (!iso) return "";
  const [a, m, j] = iso.slice(0, 10).split("-").map(Number);
  if (!a || !m) return iso;
  return `${j ? j + " " : ""}${MOIS[m - 1]} ${a}`;
}
export const aujourdhui = () => new Date().toISOString().slice(0, 10);

// Lentilles : genre du document → module d'interface qui l'ouvre (#/<module>/<id>) ;
// création : #/<creation || module>?dossier=<id>.
export const LENTILLES = [
  { genre: "carte", module: "carte", libelle: "Carte du système", aide: "Variables, acteurs et liens causaux." , unique: true },
  { genre: "decision", module: "studio", libelle: "Décision", aide: "Options, critères, contraintes.", unique: true },
  { genre: "futurs", module: "futurs", libelle: "Futurs simulés", aide: "Scénarios et incertitudes.", unique: true },
  { genre: "strategie", module: "strategie", libelle: "Stratégie", aide: "Objectifs, leviers, jalons.", unique: true },
  { genre: "critique", module: "critique", libelle: "Analyses critiques", aide: "Arguments, biais, hypothèses fragiles.", unique: false },
  { genre: "journal", module: "journal", libelle: "Journal des décisions", aide: "Ce qui a été décidé, prévu, puis observé.", unique: false, creation: "journal/nouvelle" },
];

export function Etiquette({ fictif }) {
  return fictif ? html`<span class="meta dossiers-fictif" title="Données inventées pour l'exemple">fictif</span>` : null;
}

export function Erreur({ erreur }) {
  return erreur ? html`<p class="dossiers-erreur" role="alert">${String(erreur.message || erreur)}</p>` : null;
}

// Convertit un texte multiligne en liste (une entrée par ligne non vide), et inversement.
export const enListe = (t) => (t || "").split("\n").map((x) => x.trim()).filter(Boolean);
export const enTexte = (l) => (l || []).map((x) => (typeof x === "string" ? x : x.texte)).join("\n");
