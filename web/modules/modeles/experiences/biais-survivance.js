// Biais de survivance : des fonds sans talent, dont les perdants ferment.
import { el, curseur, graphiqueLignes, barres, chiffres, blocHypotheses, blocGraine, aleatoire, fmt, pct } from "../commun.js";

export function simuler({ annees, seuil, volatilite, graine, n = 1000 }) {
  const rng = aleatoire(graine);
  const fonds = d3.range(n).map(() => ({ valeur: 100, vivant: true, rendements: [] }));
  const vivants = [[0, n]];
  for (let a = 1; a <= annees; a++) {
    for (const f of fonds) {
      if (!f.vivant) continue;
      const r = rng.normale(0, volatilite); // aucun talent : espérance nulle
      f.rendements.push(r); f.valeur *= 1 + r;
      if (f.valeur < seuil * 100) f.vivant = false;
    }
    vivants.push([a, fonds.filter((f) => f.vivant).length]);
  }
  const moy = (fs) => d3.mean(fs.flatMap((f) => f.rendements)) ?? 0;
  const surv = fonds.filter((f) => f.vivant);
  return { vivants, nSurv: surv.length, moySurv: moy(surv), moyTous: moy(fonds), n };
}

export function monter(racine) {
  const p = { annees: 10, seuil: 0.7, volatilite: 0.15, graine: 1950 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneB = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const s = [
    curseur({ libelle: "Années écoulées", min: 1, max: 20, pas: 1, valeur: p.annees, format: (v) => `${v} ans`, surChangement: (v) => { p.annees = v; maj(); } }),
    curseur({ libelle: "Seuil de fermeture", min: 0.5, max: 0.95, pas: 0.05, valeur: p.seuil, format: (v) => `valeur < ${pct(v, 0)} du départ`, surChangement: (v) => { p.seuil = v; maj(); } }),
    curseur({ libelle: "Volatilité annuelle", min: 0.05, max: 0.3, pas: 0.01, valeur: p.volatilite, format: (v) => pct(v, 0), surChangement: (v) => { p.volatilite = v; maj(); } }),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, ...s.map((x) => x.noeud), blocGraine(p.graine, (g) => { p.graine = g; maj(); })), el("div", {}, zoneB, zoneC, zoneG)),
    blocHypotheses(["Rendement annuel de chaque fonds tiré selon une loi normale de moyenne 0 : aucun gérant n'a de talent.",
      "Un fonds ferme dès que sa valeur passe sous le seuil ; il disparaît alors des données « des survivants ».",
      "1 000 fonds fictifs ; rendement moyen = moyenne arithmétique des rendements annuels observés."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "années", yLibelle: "fonds encore ouverts", hauteur: 200 });
  let b = null;
  function maj() {
    const r = simuler(p);
    g.maj([{ nom: "fonds ouverts", points: r.vivants }], { yMin: 0, yMax: r.n });
    b?.detruire();
    zoneB.replaceChildren();
    b = barres(zoneB, [{ libelle: "Tous les fonds de départ", valeur: 100 * r.moyTous, classe: "mm-neutre" },
      { libelle: "Survivants seulement", valeur: 100 * r.moySurv }], { unite: "rendement annuel moyen (%)", format: (v) => `${fmt(v, 1)} %` });
    zoneC.replaceChildren(chiffres([
      { libelle: "Survivants", valeur: `${r.nSurv} / ${r.n}`, note: pct(r.nSurv / r.n, 0) },
      { libelle: "Écart créé par la seule sélection", valeur: `${fmt(100 * (r.moySurv - r.moyTous), 1)} points` },
    ]));
  }
  maj();
  return () => { g.detruire(); b?.detruire(); };
}
