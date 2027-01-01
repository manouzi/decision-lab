// Incitations : paie à la pièce, cadence et défauts ; le contrôle change ce qui est « payant ».
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, fmt, pct } from "../commun.js";

const defauts = (v) => Math.min(1, 0.02 * (v / 5) ** 2); // taux de défauts selon la cadence (pièces/heure)
const MOTIVATION = 0.5, FATIGUE = 0.1, VALEUR = 4, RETOUR = 10, COUT_CONTROLE = 3;

/** Cadence choisie par l'ouvrier, puis résultats horaires pour l'atelier (unités fictives). */
export function equilibre({ prime, controle, retenue }) {
  let v = 0, meilleur = -Infinity;
  for (let i = 0; i <= 200; i++) {
    const x = i / 10;
    const u = (prime + MOTIVATION) * x - retenue * controle * defauts(x) * x - (FATIGUE * x * x) / 2;
    if (u > meilleur) { meilleur = u; v = x; }
  }
  const d = defauts(v), chezClients = v * d * (1 - controle);
  const atelier = VALEUR * v * (1 - d) - RETOUR * chezClients - prime * v + retenue * controle * d * v - COUT_CONTROLE * controle;
  return { cadence: v, tauxDefauts: d, chezClients, atelier };
}

export function monter(racine) {
  const p = { prime: 1, controle: 0, retenue: 5 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c = [
    curseur({ libelle: "Prime par pièce produite", min: 0, max: 2, pas: 0.05, valeur: p.prime, format: (v) => `${fmt(v, 2)} €`, surChangement: (v) => { p.prime = v; maj(); } }),
    curseur({ libelle: "Probabilité de contrôle d'une pièce", min: 0, max: 0.9, pas: 0.05, valeur: p.controle, format: (v) => pct(v, 0),
      aide: "Une pièce défectueuse contrôlée est écartée avant d'arriver au client.", surChangement: (v) => { p.controle = v; maj(); } }),
    curseur({ libelle: "Retenue par défaut détecté", min: 0, max: 20, pas: 0.5, valeur: p.retenue, format: (v) => `${fmt(v, 1)} €`, surChangement: (v) => { p.retenue = v; maj(); } }),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, ...c.map((x) => x.noeud)), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "L'ouvrier choisit sa cadence pour maximiser sa prime, plus un peu de satisfaction à produire, moins la fatigue (croissante) et les retenues attendues.",
      "Le taux de défauts augmente avec le carré de la cadence ; un défaut non contrôlé coûte 10 € à l'atelier (retour), une bonne pièce lui rapporte 4 €.",
      "Le contrôle coûte à l'atelier en proportion de son intensité. Salaire fixe omis (il ne change pas la cadence). Tous les montants sont fictifs.",
    ], ["Un ouvrier réel n'est pas qu'un calculateur : fierté du travail, normes d'équipe et confiance comptent, et le modèle les ignore presque entièrement."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "prime par pièce (€)", yLibelle: "par heure", hauteur: 260 });

  function maj() {
    const xs = d3.range(0, 2.0001, 0.05), res = xs.map((t) => equilibre({ ...p, prime: t }));
    g.maj([
      { nom: "pièces produites", points: xs.map((t, i) => [t, res[i].cadence]) },
      { nom: "défauts arrivés chez les clients (× 5)", points: xs.map((t, i) => [t, 5 * res[i].chezClients]) },
      { nom: "résultat de l'atelier (€)", points: xs.map((t, i) => [t, res[i].atelier]), pointille: true },
    ], { marques: [{ x: p.prime, libelle: "prime actuelle" }] });
    const r = equilibre(p), iMax = d3.maxIndex(res, (x) => x.atelier);
    zoneC.replaceChildren(chiffres([
      { libelle: "Cadence", valeur: `${fmt(r.cadence, 1)} pièces/h`, note: `taux de défauts : ${pct(r.tauxDefauts, 1)}` },
      { libelle: "Défauts qui arrivent aux clients", valeur: `${fmt(r.chezClients, 2)} /h`, classe: r.chezClients > 1 ? "mm-alerte" : "" },
      { libelle: "Résultat de l'atelier", valeur: `${fmt(r.atelier, 1)} €/h`, note: `meilleure prime ici : ${fmt(xs[iMax], 2)} € (${fmt(res[iMax].atelier, 1)} €/h)` },
    ]),
    el("p", { class: "mm-lecture" }, p.prime > xs[iMax] + 0.1
      ? "La prime pousse à produire vite, et ce qui n'est pas contrôlé (la qualité) se dégrade : l'atelier paie plus pour gagner moins."
      : "Augmentez la prime sans contrôle, puis ajoutez du contrôle : la prime « raisonnable » dépend de ce que l'on vérifie."));
  }
  maj();
  return () => g.detruire();
}
