// Résilience : réserve (qui ne rapporte rien) contre rendement, face à des chocs aléatoires reproductibles.
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, blocGraine, aleatoire, fmt, pct } from "../commun.js";

const ENTREPRISES = 200, PERIODES = 40, RENDEMENT = 0.04;
const NIVEAUX = d3.range(0, 0.61, 0.05);

export function simuler({ reserve, frequence, gravite, graine }) {
  const alea = aleatoire(graine);
  const finaux = [];
  let survivantes = 0;
  for (let i = 0; i < ENTREPRISES; i++) {
    let capital = 100, vivante = true;
    for (let t = 0; t < PERIODES && vivante; t++) {
      if (alea() < frequence) {
        const choc = capital * gravite * (0.5 + alea()); // ampleur variable autour de la gravité
        if (choc > capital * reserve) vivante = false; else capital -= choc;
      }
      capital += capital * (1 - reserve) * RENDEMENT; // seule la part investie rapporte
    }
    if (vivante) { survivantes++; finaux.push(capital); }
  }
  return { survie: survivantes / ENTREPRISES, mediane: finaux.length ? d3.median(finaux) : 0 };
}

export function monter(racine) {
  const p = { reserve: 0.15, frequence: 0.05, gravite: 0.2, graine: 1973 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div"), zoneGraine = el("div");
  const c = (cle, libelle, min, max, pas, aide) => curseur({ libelle, min, max, pas, valeur: p[cle], format: (v) => pct(v, 0), aide,
    surChangement: (v) => { p[cle] = v; maj(); } });
  const curseurs = [
    c("reserve", "Part du capital en réserve", 0, 0.6, 0.05, "La réserve ne rapporte rien mais absorbe les chocs."),
    c("frequence", "Probabilité d'un choc par période", 0, 0.3, 0.01),
    c("gravite", "Gravité typique d'un choc", 0.05, 0.5, 0.05, "En part du capital ; chaque choc varie de 0,5 à 1,5 fois cette valeur."),
  ];
  zoneGraine.append(blocGraine(p.graine, (g) => { p.graine = g; maj(); }));
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, curseurs.map((x) => x.noeud), zoneGraine), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      `${ENTREPRISES} entreprises fictives, ${PERIODES} périodes, capital initial 100 ; la part investie rapporte ${pct(RENDEMENT, 0)} par période.`,
      "Un choc doit être payé comptant : s'il dépasse la réserve, l'entreprise disparaît (elle ne peut pas vendre ses investissements à temps).",
      "Après chaque période, la réserve est reconstituée à la part choisie. Tirages reproductibles avec la graine affichée.",
    ], ["Modèle jouet : paramètres illustratifs, chocs indépendants, aucune aide extérieure ni adaptation des entreprises."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "part du capital en réserve (%)", yLibelle: "%", hauteur: 260 });

  function maj() {
    const courbe = NIVEAUX.map((r) => ({ r, ...simuler({ ...p, reserve: r }) }));
    const maxMed = d3.max(courbe, (d) => d.mediane) || 1;
    g.maj([
      { nom: "entreprises survivantes (%)", points: courbe.map((d) => [100 * d.r, 100 * d.survie]) },
      { nom: "capital médian des survivantes (% du meilleur)", points: courbe.map((d) => [100 * d.r, 100 * d.mediane / maxMed]), pointille: true },
    ], { yMin: 0, yMax: 100, marques: [{ x: 100 * p.reserve, libelle: "votre choix" }] });
    const ici = simuler(p);
    const ensemble = (d) => d.survie * d.mediane; // capital moyen espéré, faillites comprises (approximation)
    const meilleur = courbe.reduce((a, b) => (ensemble(b) > ensemble(a) ? b : a));
    zoneC.replaceChildren(chiffres([
      { libelle: "Entreprises survivantes", valeur: pct(ici.survie, 0), classe: ici.survie < 0.5 ? "mm-alerte" : "" },
      { libelle: "Capital médian des survivantes", valeur: fmt(ici.mediane, 0), note: "capital initial : 100" },
      { libelle: "Réserve qui maximise survie × capital", valeur: pct(meilleur.r, 0), note: "sur les niveaux testés, avec ces chocs" },
    ]),
    el("p", { class: "mm-lecture" }, "Sans chocs, la réserve n'est qu'un manque à gagner. Avec des chocs, un peu de réserve sauve beaucoup d'entreprises ; au-delà, chaque point de réserve coûte du rendement pour une protection de plus en plus faible."));
  }
  maj();
  return () => g.detruire();
}
