// Théorie des jeux : tournoi de dilemme du prisonnier répété (gains 5/3/1/0), avec erreurs d'exécution.
import { el, curseur, barres, chiffres, blocHypotheses, blocGraine, aleatoire, fmt, pct } from "../commun.js";

const GAIN = { CC: 3, CT: 0, TC: 5, TT: 1 }; // clé : mon coup + coup de l'autre (C = coopérer, T = trahir)

// Chaque stratégie : (mes coups, ses coups, hasard) → "C" ou "T".
export const STRATEGIES = {
  "Donnant-donnant": (moi, lui) => (lui.length ? lui[lui.length - 1] : "C"),
  "Toujours trahir": () => "T",
  "Toujours coopérer": () => "C",
  "Rancunier": (moi, lui) => (lui.includes("T") ? "T" : "C"),
  "Au hasard": (moi, lui, rng) => (rng() < 0.5 ? "C" : "T"),
};

export function tournoi({ tours, bruit, graine, repetitions = 20 }) {
  const rng = aleatoire(graine), noms = Object.keys(STRATEGIES);
  const score = Object.fromEntries(noms.map((n) => [n, 0])), matchs = Object.fromEntries(noms.map((n) => [n, 0]));
  for (let i = 0; i < noms.length; i++) for (let j = i; j < noms.length; j++) for (let k = 0; k < repetitions; k++) {
    const a = [], b = [];
    for (let t = 0; t < tours; t++) {
      let ca = STRATEGIES[noms[i]](a, b, rng), cb = STRATEGIES[noms[j]](b, a, rng);
      if (rng() < bruit) ca = ca === "C" ? "T" : "C";
      if (rng() < bruit) cb = cb === "C" ? "T" : "C";
      a.push(ca); b.push(cb);
      score[noms[i]] += GAIN[ca + cb] / tours; score[noms[j]] += GAIN[cb + ca] / tours;
    }
    matchs[noms[i]]++; matchs[noms[j]]++;
  }
  return noms.map((n) => ({ nom: n, moyenne: score[n] / matchs[n] })).sort((x, y) => y.moyenne - x.moyenne);
}

export function monter(racine) {
  const p = { tours: 50, bruit: 0, graine: 1984 };
  let graph = null;
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c = [
    curseur({ libelle: "Nombre de tours par match", min: 1, max: 200, pas: 1, valeur: p.tours, format: (v) => fmt(v, 0), surChangement: (v) => { p.tours = v; maj(); } }),
    curseur({ libelle: "Probabilité d'erreur", min: 0, max: 0.2, pas: 0.01, valeur: p.bruit, format: (v) => pct(v, 0),
      aide: "Un coup est joué à l'inverse de l'intention (malentendu).", surChangement: (v) => { p.bruit = v; maj(); } }),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, ...c.map((x) => x.noeud), blocGraine(p.graine, (g) => { p.graine = g; maj(); })), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Gains par tour : 3 chacun si les deux coopèrent, 1 chacun si les deux trahissent, 5 pour le traître et 0 pour l'autre sinon.",
      "Chaque stratégie rencontre chacune des autres et une copie d'elle-même, 20 fois par paire pour lisser la chance ; le nombre de tours est le même pour tous.",
      "Erreurs et stratégie « au hasard » tirées selon la graine affichée.",
    ], ["Le classement dépend entièrement des stratégies présentes : avec d'autres participants, il peut changer."]));

  function maj() {
    const res = tournoi(p);
    graph?.detruire();
    graph = barres(zoneG, res.map((r) => ({ libelle: r.nom, valeur: r.moyenne })), { unite: "gain moyen par tour", format: (v) => fmt(v, 2), max: 5 });
    const tt = res.find((r) => r.nom === "Toujours trahir");
    zoneC.replaceChildren(chiffres([
      { libelle: "Vainqueur", valeur: res[0].nom },
      { libelle: "Rang de « Toujours trahir »", valeur: `${res.indexOf(tt) + 1}ᵉ sur ${res.length}`.replace("1ᵉ", "1er") },
      { libelle: "Gain de la coopération mutuelle", valeur: fmt(3, 2), note: "référence : trahison mutuelle = 1" },
    ]),
    el("p", { class: "mm-lecture" }, p.tours === 1
      ? "Sur un seul tour, il n'y a pas d'avenir à protéger : trahir est toujours plus payant."
      : "Quand le jeu se répète, réagir à la trahison protège, et coopérer d'abord rapporte. Ajoutez un peu d'erreurs : la stratégie qui ne pardonne jamais recule ; avec beaucoup d'erreurs, la coopération ne tient plus."));
  }
  maj();
  return () => graph?.detruire();
}
