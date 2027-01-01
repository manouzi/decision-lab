// Effet de levier : le même effort appliqué à quatre endroits d'un petit système stock-flux.
import { el, curseur, graphiqueLignes, barres, chiffres, blocHypotheses, fmt } from "../commun.js";

const BASE = { a: 20, r: 0.08, d: 0.05, K: 3000 }, DEPART = 200;
const LEVIERS = [
  { cle: "a", libelle: "Plus d'acquisition", appliquer: (q, e) => ({ ...q, a: q.a * (1 + e) }) },
  { cle: "r", libelle: "Plus de bouche-à-oreille", appliquer: (q, e) => ({ ...q, r: q.r * (1 + e) }) },
  { cle: "d", libelle: "Moins de départs", appliquer: (q, e) => ({ ...q, d: q.d * (1 - e) }) },
  { cle: "K", libelle: "Marché plus grand", appliquer: (q, e) => ({ ...q, K: q.K * (1 + e) }) },
];

export function trajectoire(q, mois) {
  const c = [DEPART];
  for (let t = 1; t <= mois; t++) {
    const x = c[t - 1];
    c.push(Math.max(0, x + q.a + q.r * x * (1 - x / q.K) - q.d * x));
  }
  return c;
}

export function monter(racine) {
  const p = { effort: 20, mois: 36 };
  const zoneB = el("div", { class: "mm-zone-graphique" }), zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c1 = curseur({ libelle: "Taille de l'effort", min: 5, max: 50, pas: 5, valeur: p.effort, format: (v) => `${v} %`,
    aide: "Amélioration relative du paramètre choisi (même pourcentage pour chaque levier).", surChangement: (v) => { p.effort = v; maj(); } });
  const c2 = curseur({ libelle: "Horizon", min: 3, max: 120, pas: 3, valeur: p.mois, format: (v) => `${v} mois`, surChangement: (v) => { p.mois = v; maj(); } });
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, c1.noeud, c2.noeud), el("div", {}, zoneB, zoneG, zoneC)),
    blocHypotheses([
      `Clients(t+1) = clients + acquisition (${BASE.a}/mois) + bouche-à-oreille (${BASE.r} × clients × (1 − clients / marché)) − départs (${BASE.d} × clients).`,
      `Départ : ${DEPART} clients ; marché potentiel : ${BASE.K}. Tous les paramètres sont fictifs.`,
      "« Même effort » signifie ici « même pourcentage d'amélioration » : dans la réalité, ces efforts n'ont ni le même coût ni la même faisabilité.",
    ], ["Modèle jouet déterministe : il illustre que le classement des leviers dépend de la structure et de l'horizon, il ne mesure rien."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "mois", yLibelle: "clients", hauteur: 220 });
  let graphiqueB = null;

  function maj() {
    const e = p.effort / 100;
    const base = trajectoire(BASE, p.mois), fin = base[p.mois];
    const res = LEVIERS.map((l) => {
      const tr = trajectoire(l.appliquer(BASE, e), p.mois);
      return { ...l, tr, gain: tr[p.mois] - fin };
    });
    const meilleur = res.reduce((x, y) => (y.gain > x.gain ? y : x));
    const pire = res.reduce((x, y) => (y.gain < x.gain ? y : x));
    graphiqueB?.detruire();
    graphiqueB = barres(zoneB, res.map((r) => ({ libelle: r.libelle, valeur: r.gain, classe: r === meilleur ? "" : "mm-neutre" })),
      { unite: `clients gagnés à ${p.mois} mois`, format: (v) => `+${fmt(v, 0)}` });
    g.maj([{ nom: "sans effort", points: base.map((v, i) => [i, v]), pointille: true, classe: "mm-neutre" },
      { nom: `avec le meilleur levier (${meilleur.libelle.toLowerCase()})`, points: meilleur.tr.map((v, i) => [i, v]) }], { yMin: 0 });
    zoneC.replaceChildren(chiffres([
      { libelle: "Clients sans effort", valeur: fmt(fin, 0), note: `à ${p.mois} mois` },
      { libelle: "Meilleur levier", valeur: meilleur.libelle, classe: "mm-fort", note: `+${fmt(meilleur.gain, 0)} clients` },
      { libelle: "Rapport entre le meilleur et le moins bon levier", valeur: `× ${fmt(meilleur.gain / Math.max(pire.gain, 0.5), 1)}`, note: `moins bon : ${pire.libelle.toLowerCase()}` },
    ]),
    el("p", { class: "mm-lecture" }, "Changez l'horizon : à court terme, agir sur l'arrivée directe domine ; à plus long terme, les leviers qui s'accumulent dans le stock ou s'appuient sur une boucle prennent le dessus."));
  }
  maj();
  return () => { g.detruire(); graphiqueB?.detruire(); };
}
