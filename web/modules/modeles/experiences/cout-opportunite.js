// Coût d'opportunité : répartir 10 heures entre deux activités à rendements décroissants.
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, fmt } from "../commun.js";

const HEURES = 10;
const valeur = (a, h) => a * Math.log(1 + h); // rendements décroissants (hypothèse)
const marginale = (a, h) => a / (1 + h);

export function monter(racine) {
  let hF = 5, A = 6, B = 4;
  const zoneG = el("div", { class: "mm-zone-graphique" });
  const zoneC = el("div");
  const cH = curseur({ libelle: "Heures de formation", min: 0, max: HEURES, pas: 0.5, valeur: hF,
    format: (v) => `${fmt(v, 1)} h (mission : ${fmt(HEURES - v, 1)} h)`, surChangement: (v) => { hF = v; maj(); } });
  const cA = curseur({ libelle: "Intérêt de la formation", min: 1, max: 10, pas: 0.5, valeur: A, format: (v) => fmt(v, 1),
    aide: "Valeur de la première heure (unités fictives).", surChangement: (v) => { A = v; maj(); } });
  const cB = curseur({ libelle: "Intérêt de la mission", min: 1, max: 10, pas: 0.5, valeur: B, format: (v) => fmt(v, 1),
    surChangement: (v) => { B = v; maj(); } });
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, cH.noeud, cA.noeud, cB.noeud), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Chaque activité rapporte a·ln(1 + heures) : chaque heure rapporte moins que la précédente.",
      "Les deux activités sont indépendantes (pas de complémentarité) et mesurées sur la même échelle.",
      "Les valeurs sont fictives : le modèle illustre le raisonnement à la marge, il ne mesure rien.",
    ], ["Dans la réalité, valeurs hétérogènes (argent, plaisir, apprentissage) : les ramener à une échelle commune est un choix, pas un fait."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "heures de formation", yLibelle: "valeur totale", hauteur: 260 });

  function maj() {
    const pts = d3.range(0, HEURES + 0.001, 0.25).map((h) => [h, valeur(A, h) + valeur(B, HEURES - h)]);
    const opt = Math.max(0, Math.min(HEURES, (A * (1 + HEURES) - B) / (A + B)));
    const vOpt = valeur(A, opt) + valeur(B, HEURES - opt);
    const v = valeur(A, hF) + valeur(B, HEURES - hF);
    g.maj([{ nom: "valeur totale selon la répartition", points: pts }], {
      yMin: 0, marques: [{ x: hF, libelle: "votre choix" }, { x: opt, libelle: "meilleure répartition", decalage: 14 }] });
    const mF = marginale(A, hF), mM = marginale(B, HEURES - hF);
    zoneC.replaceChildren(chiffres([
      { libelle: "Valeur de votre répartition", valeur: fmt(v, 2) },
      { libelle: "Dernière heure de formation : elle rapporte", valeur: fmt(mF, 2), note: `et coûte ${fmt(mM, 2)} : ce qu'aurait rapporté une heure de mission de plus` },
      { libelle: "Valeur perdue face à la meilleure répartition", valeur: fmt(vOpt - v, 2), note: `meilleure répartition : ${fmt(opt, 1)} h de formation`, classe: vOpt - v > 0.05 ? "mm-alerte" : "" },
    ]),
    el("p", { class: "mm-lecture" }, Math.abs(mF - mM) < 0.08
      ? "Les deux dernières heures rapportent autant : déplacer une heure ne ferait rien gagner. C'est la meilleure répartition."
      : mF > mM ? "Une heure de formation en plus rapporterait plus qu'elle ne coûte : déplacez le curseur vers la droite."
        : "La dernière heure de formation coûte plus qu'elle ne rapporte : son coût d'opportunité dépasse sa valeur."));
  }
  maj();
  return () => g.detruire();
}
