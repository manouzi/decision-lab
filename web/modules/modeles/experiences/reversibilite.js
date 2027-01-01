// Réversibilité : investir maintenant, investir avec sortie possible, ou attendre un an pour apprendre.
import { el, curseur, barres, chiffres, blocHypotheses, fmt, pct } from "../commun.js";

const MISE = 100, MOYENNE = 105;

export function strategies({ p, ecart, attente, recup }) {
  // Valeurs des deux issues, réglées pour que la valeur attendue reste proche de MOYENNE.
  const haut = MOYENNE + ecart * (1 - p) * 2, bas = Math.max(0, MOYENNE - ecart * p * 2);
  const maintenant = p * haut + (1 - p) * bas - MISE;
  // Sortie possible : si l'issue est mauvaise, on récupère une part de la mise au lieu d'encaisser « bas ».
  const avecSortie = p * (haut - MISE) + (1 - p) * Math.max(bas - MISE, -MISE * (1 - recup));
  const attendre = (1 - attente) * p * Math.max(0, haut - MISE) + (1 - attente) * (1 - p) * Math.max(0, bas - MISE);
  return { haut, bas, maintenant, avecSortie, attendre };
}

export function monter(racine) {
  const q = { p: 0.5, ecart: 55, attente: 0.1, recup: 0.6 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c = (cle, libelle, min, max, pas, format, aide) => curseur({ libelle, min, max, pas, valeur: q[cle], format, aide,
    surChangement: (v) => { q[cle] = v; maj(); } });
  const curseurs = [
    c("p", "Probabilité de la bonne issue", 0.1, 0.9, 0.05, (v) => pct(v, 0)),
    c("ecart", "Incertitude (écart entre les issues)", 0, 100, 5, (v) => fmt(v, 0), "0 = aucune incertitude."),
    c("attente", "Coût de l'attente", 0, 0.5, 0.05, (v) => pct(v, 0), "Part de la valeur perdue en attendant un an."),
    c("recup", "Mise récupérable en cas de sortie", 0, 1, 0.05, (v) => pct(v, 0), "0 % = décision totalement irréversible."),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, curseurs.map((x) => x.noeud)), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      `La mise est de ${MISE} ; le projet vaut « haut » ou « bas », avec une valeur attendue de ${MOYENNE} tant que l'issue basse reste positive.`,
      "Attendre un an révèle l'issue avec certitude ; on n'investit alors que si c'est rentable, mais on perd une part de la valeur.",
      "Investir avec sortie : si l'issue est mauvaise, on abandonne et on récupère la part indiquée de la mise.",
      "Neutralité face au risque, aucune actualisation : un modèle jouet aux valeurs fictives.",
    ], ["Dans la réalité, attendre n'apprend qu'en partie, et les probabilités sont elles-mêmes incertaines."]));
  let graphique = null;

  function maj() {
    const s = strategies(q);
    const options = [
      { libelle: "Investir tout de suite", valeur: s.maintenant },
      { libelle: "Investir, avec sortie possible", valeur: s.avecSortie },
      { libelle: "Attendre un an, puis décider", valeur: s.attendre },
    ];
    const meilleure = options.reduce((a, b) => (b.valeur > a.valeur ? b : a));
    graphique?.detruire();
    graphique = barres(zoneG, options.map((o) => ({ ...o, classe: o === meilleure ? "" : "mm-neutre" })),
      { unite: "valeur attendue nette (unités fictives)", format: (v) => fmt(v, 1) });
    zoneC.replaceChildren(chiffres([
      { libelle: "Issues possibles", valeur: `${fmt(s.haut, 0)} ou ${fmt(s.bas, 0)}`, note: `pour une mise de ${MISE}` },
      { libelle: "Valeur de l'option d'attente", valeur: fmt(s.attendre - s.maintenant, 1), note: "attendre − investir tout de suite",
        classe: s.attendre > s.maintenant ? "mm-fort" : "" },
      { libelle: "Valeur de la réversibilité", valeur: fmt(s.avecSortie - s.maintenant, 1), note: "ce que vaut la possibilité de sortir" },
    ]),
    el("p", { class: "mm-lecture" }, q.ecart === 0
      ? "Sans incertitude, attendre n'apprend rien : l'option d'attente ne vaut rien, elle ne fait que coûter."
      : meilleure.libelle.startsWith("Attendre") ? "L'incertitude est forte et la décision difficile à défaire : attendre pour apprendre vaut plus que son coût."
        : meilleure.libelle.includes("sortie") ? "Une sortie possible rend l'engagement immédiat intéressant : on agit tout de suite, et l'on corrige si l'issue est mauvaise."
          : "Ici, l'attente coûte trop cher au regard de ce qu'elle apprend : mieux vaut s'engager tout de suite."));
  }
  maj();
  return () => graphique?.detruire();
}
