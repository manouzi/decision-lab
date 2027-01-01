// Expérience 9 — Décider vite ou s'informer : arrêt optimal et valeur d'un échantillon.
import { html, nf, pc } from "../commun.js";
import { monterDefinition, Curseur, Courbes } from "./cadre.js";

const DEF = {
  numero: 9,
  titre: "Décider vite, ou chercher encore ?",
  probleme: html`<p><strong>Premier cas.</strong> Inès (personnage fictif) cherche une colocation. Les annonces arrivent une par une ; une visite refusée
    est perdue, car quelqu'un d'autre la prend. Combien de visites faire « pour voir », avant d'accepter la première qui bat toutes les précédentes ?</p>
    <p><strong>Second cas.</strong> Elle hésite entre sa méthode de travail actuelle et une nouvelle. Chaque semaine d'essai coûte un peu et donne une
    mesure bruitée de l'écart entre les deux. Combien de semaines d'essai valent la peine ?</p>`,
  prediction: {
    question: "Sur 20 annonces, combien faut-il en visiter sans choisir pour avoir le plus de chances de prendre la meilleure ?",
    choix: ["1 ou 2", "environ 4", "environ 7", "environ 10", "15 ou plus"],
    verdict: (p, r) => {
      const k = r.arret.resultat.meilleur_k_pour_le_meilleur, n = r.arret.resultat.candidats;
      return `La simulation donne ${k} visites d'observation sur ${n} (repère théorique : n / e ≈ ${nf(n / Math.E, 1)}). Vous aviez répondu « ${p} ». `
        + "Beaucoup de gens attendent trop peu… ou beaucoup trop.";
    },
  },
  parametres: { candidats: 20, cout_examen: 0, moyenne_a_priori: 0.5, incertitude_a_priori: 2, bruit_observation: 3, cout_observation: 0.03, graine: 12345 },
  controles: (p, fixer) => html`<h3 style="margin-top:0">Annonces</h3>
    <${Curseur} lib="Nombre d'annonces" v=${p.candidats} min=${5} max=${100} pas=${1} fixer=${fixer("candidats")} format=${(x) => nf(x, 0)} />
    <${Curseur} lib="Coût d'une visite (en qualité, sur 1)" v=${p.cout_examen} min=${0} max=${0.03} pas=${0.001} fixer=${fixer("cout_examen")} />
    <h3>Essai de la nouvelle méthode</h3>
    <${Curseur} lib="Gain attendu a priori de la nouvelle méthode" v=${p.moyenne_a_priori} min=${-2} max=${2} pas=${0.1} fixer=${fixer("moyenne_a_priori")} />
    <${Curseur} lib="Incertitude a priori sur ce gain (écart-type)" v=${p.incertitude_a_priori} min=${0.2} max=${4} pas=${0.1} fixer=${fixer("incertitude_a_priori")} />
    <${Curseur} lib="Bruit d'une semaine d'essai (écart-type)" v=${p.bruit_observation} min=${0.5} max=${8} pas=${0.5} fixer=${fixer("bruit_observation")} />
    <${Curseur} lib="Coût d'une semaine d'essai" v=${p.cout_observation} min=${0} max=${0.2} pas=${0.005} fixer=${fixer("cout_observation")} />
    <label class="studio-petit">Graine <input type="number" style="width:90px" value=${p.graine} onChange=${(e) => fixer("graine")(Number(e.target.value))} /></label>`,
  lancer: async (api, p) => {
    const [arret, ech] = await Promise.all([
      api.post("/api/decision/experiences/arret-optimal", { candidats: p.candidats, cout_examen: p.cout_examen, tirages: 5000, graine: p.graine }),
      api.post("/api/decision/experiences/echantillon", { moyenne_a_priori: p.moyenne_a_priori, incertitude_a_priori: p.incertitude_a_priori,
        bruit_observation: p.bruit_observation, cout_observation: p.cout_observation, observations_max: 40, tirages: 20000, graine: p.graine })]);
    return { arret, ech, hypotheses: [...arret.hypotheses, ...ech.hypotheses], limites: [...arret.limites, ...ech.limites], graine: p.graine };
  },
  resultats: (r) => {
    const A = r.arret.resultat, E = r.ech.resultat;
    return html`<h3 style="margin-top:0">Annonces : combien observer avant de choisir ?</h3>
      <${Courbes} x="annonces visitées sans choisir" y="probabilité / qualité" reperes=${[{ x: A.repere_n_sur_e, texte: "n / e" }]}
        series=${[{ nom: "prendre la meilleure (simulé)", points: A.lignes.map((l) => [l.observes, l.p_meilleur]) },
                  { nom: "théorie", pointille: true, points: A.lignes.map((l) => [l.observes, l.p_meilleur_theorique]) },
                  { nom: "qualité nette", points: A.lignes.map((l) => [l.observes, l.utilite_nette]) }]} />
      <p>Pour maximiser la chance de prendre <em>la</em> meilleure : observer ${A.meilleur_k_pour_le_meilleur} annonces
        (chance ${pc(A.lignes[A.meilleur_k_pour_le_meilleur].p_meilleur)}). Pour maximiser la qualité moyenne obtenue, coût des visites déduit : ${A.meilleur_k_pour_l_utilite} annonces seulement.</p>
      <h3>Essai : combien de semaines valent la peine ?</h3>
      <${Courbes} x="semaines d'essai" y="valeur" series=${[
        { nom: "valeur de l'information", points: E.lignes.map((l) => [l.observations, l.valeur_information]) },
        { nom: "simulée", pointille: true, points: E.lignes.map((l) => [l.observations, l.valeur_information_mc]) },
        { nom: "coût", points: E.lignes.map((l) => [l.observations, l.cout]) },
        { nom: "valeur nette", points: E.lignes.map((l) => [l.observations, l.valeur_nette]) }]}
        reperes=${[{ y: E.evpi, texte: "plafond : information parfaite" }]} />
      <p>Nombre de semaines d'essai qui maximise la valeur nette : <strong>${E.observations_optimales}</strong>. Sans essai, on choisirait la méthode ${E.decision_sans_information}.
        Chaque semaine supplémentaire rapporte moins que la précédente.</p>`;
  },
  comparer: (a, b) => html`<table class="studio-table"><thead><tr><th></th><th class="n">A</th><th class="n">B</th></tr></thead><tbody>
    <tr><td>Annonces / coût d'une visite</td><td class="n">${a.par.candidats} / ${nf(a.par.cout_examen)}</td><td class="n">${b.par.candidats} / ${nf(b.par.cout_examen)}</td></tr>
    <tr><td>Observer avant de choisir (meilleure)</td><td class="n">${a.r.arret.resultat.meilleur_k_pour_le_meilleur}</td><td class="n">${b.r.arret.resultat.meilleur_k_pour_le_meilleur}</td></tr>
    <tr><td>Observer avant de choisir (qualité nette)</td><td class="n">${a.r.arret.resultat.meilleur_k_pour_l_utilite}</td><td class="n">${b.r.arret.resultat.meilleur_k_pour_l_utilite}</td></tr>
    <tr><td>Semaines d'essai optimales</td><td class="n">${a.r.ech.resultat.observations_optimales}</td><td class="n">${b.r.ech.resultat.observations_optimales}</td></tr>
    <tr><td>Plafond (information parfaite)</td><td class="n">${nf(a.r.ech.resultat.evpi)}</td><td class="n">${nf(b.r.ech.resultat.evpi)}</td></tr></tbody></table>`,
  mecanismes: html`<ul>
    <li><strong>Explorer, puis exploiter.</strong> Les premières observations servent à calibrer ce qu'est une « bonne » option ; trop peu, on se contente du premier venu ; trop, la meilleure est déjà passée.</li>
    <li><strong>L'objectif change la règle.</strong> Vouloir <em>la</em> meilleure pousse à observer environ 37 % des options ; vouloir une option <em>bonne</em>, surtout si chercher coûte, pousse à s'arrêter bien plus tôt.</li>
    <li><strong>Rendements décroissants de l'information.</strong> Chaque semaine d'essai réduit moins l'incertitude que la précédente ; dès que son coût dépasse ce qu'elle rapporte, il faut décider.</li>
    <li><strong>Une information ne vaut que si elle peut changer le choix</strong> : si l'a priori est très tranché, tester ne sert presque à rien.</li></ul>`,
  application: html`<p>Avant de chercher encore (un logement, un prestataire, un outil), se demander : ce que j'apprendrai peut-il changer mon choix ? combien coûte chaque
    recherche, y compris en options qui disparaissent ? Puis se fixer à l'avance une règle d'arrêt (« je regarde cinq offres, puis je prends la première meilleure
    que toutes celles-là ») plutôt que de décider au fil de l'humeur.</p>`,
};

export function monterExperience(el) { return monterDefinition(el, DEF); }
