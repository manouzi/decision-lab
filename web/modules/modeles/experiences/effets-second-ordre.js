// Effets de second ordre : élargir une route, puis la demande s'ajuste (demande induite).
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, fmt, pct } from "../commun.js";

const MOIS = 36, T0 = 20, D0 = 1.2; // minutes à vide ; demande initiale / capacité initiale
const temps = (d, c) => T0 * (1 + 0.15 * Math.pow(d / c, 4)); // fonction BPR (hypothèse courante en trafic)

export function simuler({ capacite, elasticite, delai }) {
  const C = 1 + capacite, Tinit = temps(D0, 1);
  let D = D0;
  const avec = [], premier = [], sans = [];
  for (let m = 0; m <= MOIS; m++) {
    const T = temps(D, C);
    avec.push([m, T]); premier.push([m, temps(D0, C)]); sans.push([m, Tinit]);
    const cible = D0 * Math.pow(T / Tinit, -elasticite);
    D += (cible - D) / delai;
  }
  return { avec, premier, sans, Tinit };
}

export function monter(racine) {
  const p = { capacite: 0.3, elasticite: 0.8, delai: 8 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c1 = curseur({ libelle: "Capacité ajoutée", min: 0, max: 0.6, pas: 0.05, valeur: p.capacite, format: (v) => pct(v, 0), surChangement: (v) => { p.capacite = v; maj(); } });
  const c2 = curseur({ libelle: "Sensibilité de la demande au temps de trajet", min: 0, max: 1.5, pas: 0.1, valeur: p.elasticite, format: (v) => fmt(v, 1),
    aide: "Élasticité : 0 = personne ne change ses habitudes.", surChangement: (v) => { p.elasticite = v; maj(); } });
  const c3 = curseur({ libelle: "Délai d'adaptation", min: 1, max: 24, pas: 1, valeur: p.delai, format: (v) => `${v} mois`, surChangement: (v) => { p.delai = v; maj(); } });
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, c1.noeud, c2.noeud, c3.noeud), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Temps de trajet = 20 min × (1 + 0,15 × (trafic/capacité)⁴) : forme classique des modèles de trafic, paramètres illustratifs.",
      "La demande tend vers un niveau qui dépend du temps de trajet (élasticité constante), avec un délai d'adaptation.",
      "Pas de report vers d'autres routes, pas de croissance de population : un seul mécanisme, isolé.",
    ], ["Ce modèle montre un mécanisme ; il ne prédit l'effet d'aucun projet réel. L'ampleur de la demande induite varie beaucoup selon les villes."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "mois après l'élargissement", yLibelle: "temps de trajet (min)", hauteur: 260 });
  function maj() {
    const r = simuler(p);
    g.maj([
      { nom: "sans travaux", points: r.sans, pointille: true, classe: "mm-neutre" },
      { nom: "prévision de premier ordre (trafic inchangé)", points: r.premier, pointille: true },
      { nom: "avec adaptation des usagers", points: r.avec },
    ], { yMin: T0 * 0.9 });
    const gain1 = r.Tinit - r.premier[0][1], gainF = r.Tinit - r.avec[MOIS][1];
    zoneC.replaceChildren(chiffres([
      { libelle: "Gain annoncé (premier ordre)", valeur: `${fmt(gain1, 1)} min` },
      { libelle: "Gain restant après 3 ans", valeur: `${fmt(gainF, 1)} min`, note: gain1 > 0 ? `soit ${pct(gainF / gain1, 0)} du gain annoncé` : "" },
    ]));
  }
  maj();
  return () => g.detruire();
}
