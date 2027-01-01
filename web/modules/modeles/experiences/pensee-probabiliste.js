// Pensée probabiliste : score de Brier d'une probabilité annoncée face à une fréquence réelle.
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, blocGraine, aleatoire, fmt, pct } from "../commun.js";

/** Score de Brier attendu quand on annonce p pour des événements de fréquence q. */
export const brierAttendu = (p, q) => q * (1 - p) ** 2 + (1 - q) * p ** 2;

export function simuler({ annonce, frequence, n, graine }) {
  const rng = aleatoire(graine);
  let somme = 0, realises = 0;
  for (let i = 0; i < n; i++) {
    const o = rng() < frequence ? 1 : 0;
    realises += o; somme += (annonce - o) ** 2;
  }
  return { brier: somme / n, realises, observe: realises / n };
}

export function monter(racine) {
  const p = { annonce: 0.9, frequence: 0.7, n: 50, graine: 1950 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div");
  const c = [
    curseur({ libelle: "Probabilité que vous annoncez", min: 0, max: 1, pas: 0.01, valeur: p.annonce, format: (v) => pct(v, 0), surChangement: (v) => { p.annonce = v; maj(); } }),
    curseur({ libelle: "Fréquence réelle des événements", min: 0, max: 1, pas: 0.01, valeur: p.frequence, format: (v) => pct(v, 0),
      aide: "Dans la réalité, elle est inconnue : c'est ce que l'on cherche à deviner.", surChangement: (v) => { p.frequence = v; maj(); } }),
    curseur({ libelle: "Nombre d'événements", min: 5, max: 500, pas: 5, valeur: p.n, format: (v) => fmt(v, 0), surChangement: (v) => { p.n = v; maj(); } }),
  ];
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, ...c.map((x) => x.noeud), blocGraine(p.graine, (g) => { p.graine = g; maj(); })), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Tous les événements ont la même fréquence réelle et sont indépendants ; on annonce la même probabilité pour chacun.",
      "Score de Brier : moyenne de (probabilité annoncée − issue)², l'issue valant 1 si l'événement se produit, 0 sinon. Plus bas = mieux.",
      "Les issues sont tirées au hasard (graine affichée) : sur peu d'événements, le score observé s'écarte du score attendu.",
    ], ["Un vrai prévisionniste annonce des probabilités différentes selon les cas ; ce jeu isole la seule calibration."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "probabilité annoncée (%)", yLibelle: "score de Brier attendu", hauteur: 250 });

  function maj() {
    const xs = d3.range(0, 1.0001, 0.02);
    g.maj([{ nom: "score attendu selon l'annonce", points: xs.map((x) => [100 * x, brierAttendu(x, p.frequence)]) }],
      { yMin: 0, yMax: 1, marques: [{ x: 100 * p.annonce, libelle: "votre annonce" }, { x: 100 * p.frequence, libelle: "fréquence réelle", decalage: 14 }] });
    const r = simuler(p);
    const votre = brierAttendu(p.annonce, p.frequence), mini = brierAttendu(p.frequence, p.frequence);
    zoneC.replaceChildren(chiffres([
      { libelle: "Votre score de Brier (tirage)", valeur: fmt(r.brier, 3), note: `${r.realises} événements sur ${p.n} se sont produits (${pct(r.observe, 0)})` },
      { libelle: "Votre score attendu", valeur: fmt(votre, 3), note: `meilleur possible : ${fmt(mini, 3)} en annonçant ${pct(p.frequence, 0)}`, classe: votre - mini > 0.01 ? "mm-alerte" : "" },
      { libelle: "Toujours annoncer 50 %", valeur: fmt(0.25, 3) },
    ]),
    el("p", { class: "mm-lecture" }, Math.abs(p.annonce - p.frequence) < 0.03
      ? "Votre annonce est calibrée : c'est elle qui donne le meilleur score attendu."
      : (Math.abs(p.annonce - 0.5) > Math.abs(p.frequence - 0.5) && (p.annonce - 0.5) * (p.frequence - 0.5) >= 0)
        ? "Annonce trop confiante : plus extrême que la réalité, elle est pénalisée à chaque surprise."
        : `Annonce mal placée : se rapprocher de ${pct(p.frequence, 0)} améliorerait le score attendu.`));
  }
  maj();
  return () => g.detruire();
}
