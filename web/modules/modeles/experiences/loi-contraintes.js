// Loi des contraintes : cinq postes en série, le débit est celui du plus lent.
import { el, curseur, barres, chiffres, blocHypotheses, fmt } from "../commun.js";

const POSTES = ["Découpe", "Perçage", "Assemblage", "Finition", "Emballage"];
const HEURES = 8; // une journée

export function monter(racine) {
  const cap = [14, 10, 9, 6, 12];
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const curseurs = POSTES.map((nom, i) => curseur({ libelle: nom, min: 1, max: 20, pas: 1, valeur: cap[i],
    format: (v) => `${v} pièces/h`, surChangement: (v) => { cap[i] = v; maj(); } }));
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, curseurs.map((x) => x.noeud)), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Les cinq postes sont en série : chaque pièce passe par tous, dans l'ordre.",
      "Le premier poste est alimenté sans limite et travaille à pleine capacité ; les autres traitent ce qui leur arrive, dans la limite de leur capacité.",
      "Capacités constantes, sans pannes ni variabilité : un modèle jouet, aux valeurs illustratives.",
    ], ["Dans un atelier réel, la variabilité déplace la contrainte d'un jour à l'autre et rend des tampons nécessaires."]));
  let graphique = null;

  function maj() {
    // Flux : chaque poste sort min(ce qui arrive, sa capacité) ; le reste s'accumule devant lui.
    let arrivee = cap[0];
    const attente = [];
    cap.forEach((c, i) => {
      const sortie = Math.min(arrivee, c);
      attente.push(i === 0 ? 0 : (arrivee - sortie) * HEURES);
      arrivee = sortie;
    });
    const debit = arrivee;
    const goulot = cap.indexOf(Math.min(...cap));
    graphique?.detruire();
    graphique = barres(zoneG, cap.map((c, i) => ({ libelle: POSTES[i], valeur: c, classe: i === goulot ? "" : "mm-neutre" })),
      { unite: "capacité (pièces par heure, fictif)", format: (v) => fmt(v, 0), max: 20 });
    const stock = d3.sum(attente);
    zoneC.replaceChildren(chiffres([
      { libelle: "Débit de la chaîne", valeur: `${fmt(debit, 0)} pièces/h`, note: `${fmt(debit * HEURES, 0)} pièces par journée de ${HEURES} h` },
      { libelle: "Goulot d'étranglement", valeur: POSTES[goulot], classe: "mm-fort" },
      { libelle: "Pièces en attente en fin de journée", valeur: fmt(stock, 0), classe: stock > 0 ? "mm-alerte" : "",
        note: stock > 0 ? `surtout devant : ${POSTES[attente.indexOf(Math.max(...attente))]}` : "aucun en-cours accumulé" },
    ]),
    el("p", { class: "mm-lecture" }, `Seule une hausse de la capacité du poste « ${POSTES[goulot]} » augmente le débit. Accélérer un autre poste ne fait, au mieux, rien ; en amont du goulot, cela gonfle les pièces en attente.`));
  }
  maj();
  return () => graphique?.detruire();
}
