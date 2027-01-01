// Premiers principes : reconstruire un coût à partir de ses composants, le comparer au prix par analogie.
import { el, curseur, barres, chiffres, blocHypotheses, fmt } from "../commun.js";

const PRIX_ANALOGIE = 520;

export function monter(racine) {
  const p = { matieres: 90, heures: 5, taux: 30, energie: 20, livraison: 30 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c = (cle, libelle, min, max, pas, format, aide) => curseur({ libelle, min, max, pas, valeur: p[cle], format, aide,
    surChangement: (v) => { p[cle] = v; maj(); } });
  const euros = (v) => `${fmt(v, 0)} €`;
  const curseurs = [
    c("matieres", "Bois et quincaillerie", 20, 300, 5, euros),
    c("heures", "Heures de fabrication", 1, 20, 0.5, (v) => `${fmt(v, 1)} h`),
    c("taux", "Coût d'une heure de travail", 15, 80, 1, (v) => `${fmt(v, 0)} €/h`, "Salaire et charges, hors marge (fictif)."),
    c("energie", "Énergie et outillage", 0, 100, 5, euros),
    c("livraison", "Livraison", 0, 120, 5, euros),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, curseurs.map((x) => x.noeud)), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Le coût reconstruit est la simple somme des composants choisis : matières + heures × taux + énergie + livraison.",
      `Le prix « habituel » de ${PRIX_ANALOGIE} € est fictif ; il représente le raisonnement par analogie (« ce genre d'objet coûte tant »).`,
      "Les valeurs par défaut sont illustratives ; elles ne décrivent aucun marché réel.",
    ], ["Un écart entre les deux n'est pas une preuve d'inefficacité : il peut venir de composants oubliés (risque, invendus, temps commercial, marge)."]));
  let graphique = null;

  function maj() {
    const travail = p.heures * p.taux;
    const composants = [
      { libelle: "Bois et quincaillerie", valeur: p.matieres },
      { libelle: "Travail", valeur: travail },
      { libelle: "Énergie et outillage", valeur: p.energie },
      { libelle: "Livraison", valeur: p.livraison },
    ];
    const total = d3.sum(composants, (d) => d.valeur);
    const dominant = composants.reduce((a, b) => (b.valeur > a.valeur ? b : a));
    graphique?.detruire();
    graphique = barres(zoneG, [...composants, { libelle: "Coût reconstruit", valeur: total },
      { libelle: "Prix habituel (analogie)", valeur: PRIX_ANALOGIE, classe: "mm-neutre" }],
    { unite: "euros (fictif)", format: (v) => `${fmt(v, 0)} €`, max: Math.max(PRIX_ANALOGIE, total) });
    const ecart = PRIX_ANALOGIE - total;
    zoneC.replaceChildren(chiffres([
      { libelle: "Coût reconstruit", valeur: `${fmt(total, 0)} €` },
      { libelle: "Écart avec le prix habituel", valeur: `${ecart >= 0 ? "" : "+"}${fmt(Math.abs(ecart), 0)} €`,
        note: ecart >= 0 ? "prix habituel au-dessus du coût reconstruit" : "coût reconstruit au-dessus du prix habituel", classe: Math.abs(ecart) > 150 ? "mm-alerte" : "" },
      { libelle: "Composant dominant", valeur: dominant.libelle, note: `${fmt(100 * dominant.valeur / total, 0)} % du coût reconstruit` },
    ]),
    el("p", { class: "mm-lecture" }, ecart > 150
      ? "Le prix habituel dépasse largement la somme des composants : soit un composant manque à la liste, soit le prix habituel repose sur une convention à examiner."
      : ecart < 0 ? "Le coût reconstruit dépasse le prix habituel : à ce prix, l'objet serait vendu à perte, ou la décomposition surestime un composant."
        : "Coût reconstruit et prix habituel sont proches : l'analogie semble ici raisonnable."));
  }
  maj();
  return () => graphique?.detruire();
}
