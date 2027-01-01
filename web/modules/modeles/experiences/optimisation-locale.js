// Optimisation locale : un grimpeur qui n'accepte que les pas montants, sur un paysage accidenté tiré au hasard.
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, blocGraine, aleatoire, fmt } from "../commun.js";

const XMAX = 100;

/** Paysage : somme de sinusoïdes de phases aléatoires (graine), valeurs sur une grille 0..XMAX. */
export function paysage(graine) {
  const rng = aleatoire(graine);
  const ondes = [0.06, 0.13, 0.27, 0.5].map((f, i) => ({ f, a: 1 / (i + 1) ** 0.7, ph: 2 * Math.PI * rng() }));
  return d3.range(0, XMAX + 1).map((x) => 50 + 20 * d3.sum(ondes, (o) => o.a * Math.sin(o.f * x + o.ph)));
}

/** Monte tant qu'un pas à gauche ou à droite améliore ; renvoie la position d'arrêt. */
export function grimper(h, depart, pas) {
  let x = depart;
  for (let i = 0; i < 1000; i++) {
    const voisins = [x - pas, x + pas].filter((v) => v >= 0 && v <= XMAX);
    const meilleur = voisins.reduce((a, b) => (h[b] > h[a] ? b : a), x);
    if (meilleur === x) return x;
    x = meilleur;
  }
  return x;
}

export function monter(racine) {
  const p = { depart: 10, pas: 1, redemarrages: 0, graine: 1993 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c = [
    curseur({ libelle: "Point de départ", min: 0, max: XMAX, pas: 1, valeur: p.depart, format: (v) => fmt(v, 0), surChangement: (v) => { p.depart = v; maj(); } }),
    curseur({ libelle: "Taille du pas", min: 1, max: 15, pas: 1, valeur: p.pas, format: (v) => fmt(v, 0),
      aide: "Un grand pas saute par-dessus les petites vallées, mais manque les sommets étroits.", surChangement: (v) => { p.pas = v; maj(); } }),
    curseur({ libelle: "Redémarrages au hasard", min: 0, max: 20, pas: 1, valeur: p.redemarrages, format: (v) => fmt(v, 0),
      aide: "Nouveaux départs tirés au hasard ; on garde le meilleur sommet trouvé.", surChangement: (v) => { p.redemarrages = v; maj(); } }),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, ...c.map((x) => x.noeud), blocGraine(p.graine, (g) => { p.graine = g; maj(); })), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Le paysage (option → performance) est fictif, tiré au hasard à partir de la graine ; il ne change pas pendant la recherche.",
      "Le grimpeur ne voit que ses deux voisins à un pas de distance et n'accepte que les pas qui montent.",
      "Les redémarrages partent de points tirés au hasard (même graine) ; chaque essai est supposé gratuit.",
    ], ["Dans la réalité, le paysage a de nombreuses dimensions, est inconnu et bouge ; chaque essai coûte du temps ou de l'argent."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "option", yLibelle: "performance", hauteur: 260 });

  function maj() {
    const h = paysage(p.graine);
    const rng = aleatoire(p.graine + 1);
    const departs = [p.depart, ...d3.range(p.redemarrages).map(() => Math.floor(rng() * (XMAX + 1)))];
    const arrivees = departs.map((d) => grimper(h, d, p.pas));
    const xPremier = arrivees[0], xMeilleur = arrivees.reduce((a, b) => (h[b] > h[a] ? b : a));
    const xGlobal = d3.maxIndex(h);
    g.maj([{ nom: "performance selon l'option", points: h.map((y, x) => [x, y]) }],
      { marques: [{ x: p.depart, libelle: "départ" }, { x: xMeilleur, libelle: "meilleur sommet trouvé", decalage: 14 }, { x: xGlobal, libelle: "plus haut sommet", decalage: 28 }] });
    const sommets = d3.range(1, XMAX).filter((x) => h[x] >= h[x - 1] && h[x] >= h[x + 1]).length;
    const trouve = Math.abs(h[xMeilleur] - h[xGlobal]) < 1e-9;
    zoneC.replaceChildren(chiffres([
      { libelle: "Sommet atteint depuis votre départ", valeur: fmt(h[xPremier], 1), note: `option ${xPremier}` },
      { libelle: `Meilleur sur ${departs.length} départ(s)`, valeur: fmt(h[xMeilleur], 1), classe: trouve ? "" : "mm-alerte" },
      { libelle: "Plus haut sommet du paysage", valeur: fmt(h[xGlobal], 1), note: `${sommets} sommets locaux dans ce paysage` },
    ]),
    el("p", { class: "mm-lecture" }, trouve
      ? "Le plus haut sommet est atteint. Changez la graine : est-ce toujours le cas avec aussi peu de départs ?"
      : "Le grimpeur s'est arrêté sur un sommet local : tout pas voisin fait descendre, exactement comme au sommet global."));
  }
  maj();
  return () => g.detruire();
}
