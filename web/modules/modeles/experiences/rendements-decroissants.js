// Rendements décroissants : gain marginal d'une heure supplémentaire, comparé à son coût.
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, fmt } from "../commun.js";

const HMAX = 20;
const total = (A, k, h) => A * Math.log(1 + h / k);
const marginal = (A, k, h) => A / (k + h); // dérivée du gain total

export function monter(racine) {
  const p = { A: 30, k: 2, cout: 2, h: 10 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c = (cle, libelle, min, max, pas, format, aide) => curseur({ libelle, min, max, pas, valeur: p[cle], format, aide,
    surChangement: (v) => { p[cle] = v; maj(); } });
  const curseurs = [
    c("h", "Heures consacrées", 0, HMAX, 0.5, (v) => `${fmt(v, 1)} h`),
    c("A", "Intérêt du dossier", 5, 60, 1, (v) => fmt(v, 0), "Échelle du gain total (unités fictives)."),
    c("k", "Vitesse de saturation", 0.5, 8, 0.5, (v) => fmt(v, 1), "Petit = le gain s'essouffle très vite."),
    c("cout", "Coût d'une heure", 0.5, 10, 0.5, (v) => fmt(v, 1), "Ce qu'une heure rapporterait ailleurs."),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, curseurs.map((x) => x.noeud)), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Gain total = A × ln(1 + h / k) : il augmente toujours, mais de moins en moins vite.",
      "Gain de l'heure suivante ≈ A / (k + h) ; le coût d'une heure est constant.",
      "Modèle jouet : paramètres et unités sont illustratifs, la forme de la courbe est une hypothèse.",
    ], ["Dans la réalité, la courbe est inconnue et peut commencer par des rendements croissants."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "heures", yLibelle: "gain de l'heure suivante", hauteur: 260 });

  function maj() {
    const xs = d3.range(0, HMAX + 0.001, 0.25);
    const arret = Math.max(0, Math.min(HMAX, p.A / p.cout - p.k));
    const gainNet = (h) => total(p.A, p.k, h) - p.cout * h;
    g.maj([
      { nom: "gain de l'heure suivante", points: xs.map((h) => [h, marginal(p.A, p.k, h)]) },
      { nom: "coût d'une heure", points: [[0, p.cout], [HMAX, p.cout]], pointille: true, classe: "mm-neutre" },
    ], { yMin: 0, marques: [{ x: p.h, libelle: "votre choix" }, { x: arret, libelle: "point d'arrêt", decalage: 14 }] });
    const mH = marginal(p.A, p.k, p.h);
    zoneC.replaceChildren(chiffres([
      { libelle: "Gain total", valeur: fmt(total(p.A, p.k, p.h), 1), note: `dont gain net du coût : ${fmt(gainNet(p.h), 1)}` },
      { libelle: "Gain de l'heure suivante", valeur: fmt(mH, 2), note: `coût : ${fmt(p.cout, 1)}`, classe: mH < p.cout ? "mm-alerte" : "" },
      { libelle: "Meilleur point d'arrêt", valeur: `${fmt(arret, 1)} h`, note: `gain net maximal : ${fmt(gainNet(arret), 1)}` },
    ]),
    el("p", { class: "mm-lecture" }, Math.abs(p.h - arret) <= 0.5
      ? "Vous êtes au point d'arrêt : l'heure suivante rapporterait à peu près ce qu'elle coûte."
      : p.h < arret ? "L'heure suivante rapporte encore plus qu'elle ne coûte : continuer est rentable."
        : "Le gain total monte encore, mais chaque heure coûte désormais plus qu'elle ne rapporte."));
  }
  maj();
  return () => g.detruire();
}
