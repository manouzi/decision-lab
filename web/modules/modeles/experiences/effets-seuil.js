// Effets de seuil : modèle de cascade à seuils (dans l'esprit de Granovetter, 1978), seuils tirés avec une graine.
import { el, curseur, graphiqueLignes, chiffres, blocHypotheses, blocGraine, aleatoire, fmt } from "../commun.js";

const N = 100, ETAPES = 40;

export function tirerSeuils(graine, moyenne, dispersion) {
  const alea = aleatoire(graine);
  return d3.range(N).map(() => Math.max(0, Math.min(N - 1, Math.round(alea.normale(moyenne, dispersion)))));
}

export function cascade(seuils) {
  const part = [0];
  for (let t = 1; t <= ETAPES; t++) {
    const actifs = part[t - 1];
    part.push(seuils.filter((s) => s <= actifs).length);
  }
  return part;
}

export function monter(racine) {
  const p = { moyenne: 25, dispersion: 12, graine: 1978 };
  const zoneG = el("div", { class: "mm-zone-graphique" }), zoneC = el("div"), zoneGraine = el("div");
  const c1 = curseur({ libelle: "Seuil moyen", min: 0, max: 60, pas: 1, valeur: p.moyenne, format: (v) => `${v} personnes`,
    aide: "Nombre moyen de participants qu'une personne attend avant de se joindre.", surChangement: (v) => { p.moyenne = v; maj(); } });
  const c2 = curseur({ libelle: "Dispersion des seuils", min: 1, max: 30, pas: 0.5, valeur: p.dispersion, format: (v) => fmt(v, 1),
    aide: "Écart type : plus il est grand, plus il y a d'« instigateurs » à seuil bas.", surChangement: (v) => { p.dispersion = v; maj(); } });
  zoneGraine.append(blocGraine(p.graine, (g) => { p.graine = g; maj(); }));
  racine.append(el("div", { class: "mm-experience-grille" },
    el("div", { class: "mm-commandes" }, c1.noeud, c2.noeud, zoneGraine), el("div", {}, zoneG, zoneC)),
    blocHypotheses([
      "Chaque personne participe dès que le nombre de participants atteint son seuil ; une personne de seuil 0 commence seule.",
      "Seuils tirés selon une loi normale (arrondis, bornés entre 0 et 99), avec la graine affichée.",
      "Tout le monde voit tout le monde ; aucun réseau, aucune influence différenciée. Valeurs illustratives.",
    ], ["Dans la réalité, les seuils ne sont pas observables : ce modèle montre un mécanisme possible, il ne prédit pas une foule réelle."]));
  const g = graphiqueLignes(zoneG, { xLibelle: "étape", yLibelle: "participants", hauteur: 260 });

  function maj() {
    const seuils = tirerSeuils(p.graine, p.moyenne, p.dispersion);
    const part = cascade(seuils);
    const final = part[ETAPES];
    // Sensibilité : mêmes tirages (même graine), seuil moyen plus haut d'une seule personne.
    const finalDecale = cascade(tirerSeuils(p.graine, p.moyenne + 1, p.dispersion))[ETAPES];
    g.maj([{ nom: "participants", points: part.map((v, i) => [i, v]) }], { yMin: 0, yMax: N });
    zoneC.replaceChildren(chiffres([
      { libelle: "Participation finale", valeur: `${final} sur ${N}`, classe: final > 80 ? "mm-fort" : "" },
      { libelle: "Instigateurs (seuil 0)", valeur: `${seuils.filter((s) => s === 0).length}` },
      { libelle: "Avec un seuil moyen plus haut d'une personne", valeur: `${finalDecale} sur ${N}`,
        classe: Math.abs(finalDecale - final) > 30 ? "mm-alerte" : "", note: "même foule, préférences presque identiques" },
    ]),
    el("p", { class: "mm-lecture" }, Math.abs(finalDecale - final) > 30
      ? "Vous êtes près d'un seuil : un changement minime des préférences fait basculer l'issue collective."
      : final > 80 ? "La cascade emporte presque tout le monde." : final < 10 ? "La cascade ne démarre pas : il manque des personnes à seuil bas pour relayer les premières."
        : "La cascade s'arrête en route, là où la distribution des seuils présente un « trou »."));
  }
  maj();
  return () => g.detruire();
}
