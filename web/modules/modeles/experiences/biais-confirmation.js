// Biais de confirmation : tâche inspirée de Wason (2-4-6). On teste des suites contre une règle cachée.
import { el, barres, chiffres, blocHypotheses, blocGraine, aleatoire } from "../commun.js";

// Règles possibles : toutes acceptent 2-4-6, la plupart sont plus larges que « +2 ».
export const REGLES = [
  { texte: "trois nombres strictement croissants", test: (a, b, c) => a < b && b < c },
  { texte: "trois nombres pairs", test: (a, b, c) => [a, b, c].every((x) => x % 2 === 0) },
  { texte: "le troisième est la somme des deux premiers", test: (a, b, c) => a + b === c },
  { texte: "trois nombres différents", test: (a, b, c) => a !== b && b !== c && a !== c },
];
export const hypothese = (a, b, c) => b === a + 2 && c === b + 2;
export const regleDe = (graine) => REGLES[Math.floor(aleatoire(graine)() * REGLES.length)];

export function monter(racine) {
  let graine = 1960, essais = [], revele = false, graph = null;
  const champs = [8, 10, 12].map((v, i) => el("input", { type: "number", value: v, step: 1, "aria-label": `Nombre ${i + 1}`, style: "width:5em" }));
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div"), zoneH = el("ol", { class: "mm-aide" });
  const tester = el("button", { type: "button", class: "mm-bouton", onclick: () => {
    const [a, b, c] = champs.map((x) => Math.round(+x.value || 0));
    essais.push({ a, b, c, oui: regleDe(graine).test(a, b, c), confirme: hypothese(a, b, c) });
    maj();
  } }, "Tester la suite");
  const reveler = el("button", { type: "button", class: "mm-bouton-discret", onclick: () => { revele = true; maj(); } }, "Révéler la règle");
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, el("p", {}, "Exemple connu : 2-4-6 respecte la règle."),
      el("div", { class: "mm-boutons" }, ...champs, tester), reveler,
      blocGraine(graine, (g) => { graine = g; essais = []; revele = false; maj(); })),
    el("div", {}, zoneG, zoneC, zoneH)),
    blocHypotheses([
      "Inspiré de la tâche 2-4-6 de Wason ; ici la règle cachée est tirée parmi quatre règles selon la graine (changer la graine efface les essais).",
      "Votre hypothèse de départ est fixée : « on ajoute 2 à chaque fois ». Un essai la « confirme » s'il la respecte ; sinon il pourrait la contredire.",
      "Seules les réponses oui/non sont données ; les nombres sont arrondis à l'entier.",
    ], ["Un jeu de démonstration : il montre pourquoi les tests confirmants apprennent peu, pas la fréquence du biais dans la vie réelle."]));

  function maj() {
    const n = (f) => essais.filter(f).length;
    graph?.detruire();
    graph = barres(zoneG, [
      { libelle: "Respecte « +2 », réponse oui", valeur: n((e) => e.confirme && e.oui) },
      { libelle: "Respecte « +2 », réponse non", valeur: n((e) => e.confirme && !e.oui) },
      { libelle: "Contredit « +2 », réponse oui", valeur: n((e) => !e.confirme && e.oui) },
      { libelle: "Contredit « +2 », réponse non", valeur: n((e) => !e.confirme && !e.oui) },
    ], { unite: "nombre d'essais", format: (v) => String(v), max: Math.max(3, essais.length) });
    const surprises = n((e) => e.confirme !== e.oui);
    zoneC.replaceChildren(chiffres([
      { libelle: "Essais", valeur: String(essais.length) },
      { libelle: "Essais qui pouvaient contredire « +2 »", valeur: String(n((e) => !e.confirme)), classe: essais.length >= 3 && !n((e) => !e.confirme) ? "mm-alerte" : "" },
      { libelle: "Réponses inattendues", valeur: String(surprises), note: "ce sont elles qui apprennent quelque chose" },
    ]),
    el("p", { class: "mm-lecture" }, revele ? `La règle était : ${regleDe(graine).texte}.`
      : essais.length && !n((e) => !e.confirme) ? "Tous vos essais respectent « +2 » : ils ne peuvent pas distinguer votre hypothèse d'une règle plus large."
        : "Proposez une suite, puis une autre qui contredit votre hypothèse."));
    zoneH.replaceChildren(...essais.slice(-8).map((e) => el("li", {}, `${e.a}-${e.b}-${e.c} : ${e.oui ? "oui" : "non"}`)));
  }
  maj();
  return () => graph?.detruire();
}
