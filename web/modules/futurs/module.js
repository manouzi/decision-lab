// Future Simulator (propriété : modélisation).
// Enseignement central : dix mille futurs tirés d'hypothèses fragiles restent fragiles.
import { render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { html, Page, EnTete, Panneau, Selecteur, Bouton, Note, BadgeStatut, BlocHypotheses, Chiffre, Fourchette, Curseur, ChampTexte, ORDRE_STATUTS, STATUTS } from "@ui/composants.js";
import { histogramme, tornade, bandes, nuage, frequences, ecarts, formatLecture } from "@ui/graphiques.js";

// Lecture : trois chiffres significatifs au-delà de 1 000, vrai signe moins (formatLecture du DS).
const fmt = (v, d) => (v == null || Number.isNaN(v) ? "—" : formatLecture(d == null ? v : Number(Number(v).toFixed(d))));

const CLE = "dl-futurs";
const memoire = (() => { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch { return {}; } })();
const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(memoire)); } catch {} };
// « environ 1 futur sur 10 », « environ 1 sur 400 » : une fréquence se lit mieux qu'un pourcentage à deux décimales.
const frequenceRare = (p) => {
  if (p == null) return "—";
  if (p <= 0) return "jamais observé";
  if (p >= 0.095) return `environ ${Math.round(10 * p)} futur${Math.round(10 * p) > 1 ? "s" : ""} sur 10`;
  const n = 1 / p, k = 10 ** Math.floor(Math.log10(n)), r = Math.round(n / k * (n < 30 ? 1 : 2)) / (n < 30 ? 1 : 2) * k;
  return `environ 1 futur sur ${fmt(r)}`;
};
const surCent = (p) => (p == null ? "—" : p > 0 && p < 0.01 ? "moins d'1 futur sur 100" : `${Math.round(100 * p)} futurs sur 100`);
// Seuil de réussite lisible sur l'histogramme quand la condition est de la forme « sortie > k ».
const seuilDe = (modele, id) => {
  const m = (modele.reussite?.expression || "").match(/^\s*([A-Za-z_]\w*)\s*(>=|>|<=|<)\s*(-?\d+(?:[.,]\d+)?)\s*$/);
  if (!m || m[1] !== id) return null;
  return { x: Number(m[3].replace(",", ".")), reussite: m[2].startsWith(">") ? "au-dessus" : "en-dessous", libelle: modele.reussite.libelle || "réussite" };
};
const pct = (p) => (p == null ? "—" : `${fmt(100 * p, p < 0.01 ? 2 : 0)} %`);

function Graphe({ f, donnees, options }) {
  const ref = useRef(null);
  useEffect(() => { if (!ref.current || !donnees) return; const g = f(ref.current, donnees, options || {}); return () => g.detruire(); },
    [f, JSON.stringify(donnees), JSON.stringify(options || {})]);
  return html`<div class="fu-graphe" ref=${ref}></div>`;
}

function EditeurDistribution({ dist, types, surChangement }) {
  const params = types[dist.type]?.parametres || [];
  return html`<div class="fu-dist">
    <select aria-label="Loi" class="dl-saisie" value=${dist.type} onChange=${(e) => surChangement({ type: e.currentTarget.value, ...Object.fromEntries((types[e.currentTarget.value].parametres).map((p) => [p, dist[p] ?? 0])) })}>
      ${Object.entries(types).filter(([t]) => t !== "bernoulli" && t !== "discrete").map(([t, d]) => html`<option value=${t}>${t}</option>`)}
    </select>
    <div class="fu-params">${params.map((p) => html`<label class="fu-param"><span>${p.replace("_", " ")}</span>
      <input class="dl-saisie" type="number" step="any" value=${dist[p]} onChange=${(e) => surChangement({ ...dist, [p]: Number(e.currentTarget.value) })} /></label>`)}</div>
  </div>`;
}

const identifiant = (t, pris) => {
  let base = (t || "x").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "x";
  if (/^[0-9]/.test(base)) base = "v_" + base;
  let id = base, k = 2;
  while (pris.includes(id)) id = `${base}_${k++}`;
  return id;
};
const idsPris = (m) => [...(m.variables || []), ...(m.evenements || []), ...(m.calculs || [])].map((x) => x.id);

function Modele({ modele, setModele, types, fausses, setFausses, erreurs, editable }) {
  const majVar = (i, v) => setModele({ ...modele, variables: modele.variables.map((x, k) => (k === i ? v : x)) });
  const majEv = (i, v) => setModele({ ...modele, evenements: modele.evenements.map((x, k) => (k === i ? v : x)) });
  const majCalc = (i, v) => setModele({ ...modele, calculs: modele.calculs.map((x, k) => (k === i ? v : x)) });
  const basculer = (id) => setFausses(fausses.includes(id) ? fausses.filter((x) => x !== id) : [...fausses, id]);
  const Fausse = ({ e }) => (e.alternative || ["intuition", "hypothese", "incertain"].includes(e.statut)) && html`
    <label class="fu-fausse" title=${e.alternative ? "Remplacer par l'alternative proposée" : "Décaler d'un écart-type dans le sens défavorable"}>
      <input type="checkbox" checked=${fausses.includes(e.id)} onChange=${() => basculer(e.id)} /> et si c'était faux ?</label>`;
  const statut = (e, maj) => html`<select class="dl-saisie fu-statut" value=${e.statut || ""} onChange=${(ev) => maj({ ...e, statut: ev.currentTarget.value })}>
    ${ORDRE_STATUTS.slice(0, 4).map((s) => html`<option value=${s}>${STATUTS[s]?.libelle || s}</option>`)}</select>`;
  const retirer = (cle, i) => setModele({ ...modele, [cle]: modele[cle].filter((_, k) => k !== i) });
  const ajouterVar = () => setModele({ ...modele, variables: [...(modele.variables || []), { id: identifiant("nouvelle variable", idsPris(modele)),
    libelle: "Nouvelle variable", unite: "", distribution: { type: "triangulaire", min: 0, mode: 5, max: 10 }, statut: "intuition" }] });
  const ajouterEv = () => setModele({ ...modele, evenements: [...(modele.evenements || []), { id: identifiant("evenement", idsPris(modele)),
    libelle: "Nouvel événement", probabilite: 0.1, statut: "intuition" }] });
  const ajouterCalc = () => setModele({ ...modele, calculs: [...(modele.calculs || []), { id: identifiant("calcul", idsPris(modele)), libelle: "Nouveau calcul", expression: "0" }] });
  const sorties = [...(modele.calculs || []), ...(modele.variables || [])];
  const champ = (val, maj, classe = "", place = "") => html`<input class=${"dl-saisie " + classe} value=${val || ""} placeholder=${place} onChange=${(e) => maj(e.currentTarget.value)} />`;
  const enTeteVar = (v, i) => editable
    ? html`<td class="fu-nom">${champ(v.libelle, (t) => majVar(i, { ...v, libelle: t }), "", "libellé")}
        <div class="fu-ids">${champ(v.id, (t) => majVar(i, { ...v, id: t }), "mono", "identifiant")}${champ(v.unite, (t) => majVar(i, { ...v, unite: t }), "", "unité")}</div></td>`
    : html`<td title=${v.justification || ""}><strong>${v.libelle}</strong><div class="meta mono">${v.id}${v.unite ? " · " + v.unite : ""}</div></td>`;
  const suppr = (cle, i) => editable && html`<button type="button" class="dl-bouton dl-bouton--discret dl-bouton--petit" title="Supprimer" onClick=${() => retirer(cle, i)}>Supprimer</button>`;
  return html`
    ${editable && html`<${Panneau} titre="La question" variante="filet">
      <${ChampTexte} libelle="Question simulée" valeur=${modele.question || ""} surChangement=${(t) => setModele({ ...modele, question: t })} />
      <p class="meta">Les identifiants (en police fixe) servent dans les formules : lettres, chiffres et « _ » seulement.</p>
    </${Panneau}>`}
    <${Panneau} titre="Variables incertaines" meta="chaque distribution est une hypothèse">
      <div class="fu-blocs">${(modele.variables || []).map((v, i) => html`<div class=${"fu-bloc" + (fausses.includes(v.id) ? " fausse" : "")}>
        ${editable ? html`<div class="fu-bloc-tete">${champ(v.libelle, (t) => majVar(i, { ...v, libelle: t }), "fu-libelle", "libellé")}${suppr("variables", i)}</div>
          <div class="fu-bloc-ligne">
            <label class="fu-param"><span>identifiant</span>${champ(v.id, (t) => majVar(i, { ...v, id: t }), "mono")}</label>
            <label class="fu-param"><span>unité</span>${champ(v.unite, (t) => majVar(i, { ...v, unite: t }))}</label>
            <label class="fu-param"><span>statut</span>${statut(v, (x) => majVar(i, x))}</label>
          </div>`
        : html`<div class="fu-bloc-tete"><div class="fu-libelle" title=${v.justification || ""}><strong>${v.libelle}</strong>
            <span class="meta mono"> ${v.id}${v.unite ? " · " + v.unite : ""}</span></div>${statut(v, (x) => majVar(i, x))}</div>`}
        <${EditeurDistribution} dist=${v.distribution} types=${types} surChangement=${(d) => majVar(i, { ...v, distribution: d })} />
        <${Fausse} e=${v} />
      </div>`)}</div>
      ${editable && html`<${Bouton} petit variante="secondaire" surClic=${ajouterVar}>+ Ajouter une variable</${Bouton}>`}
    </${Panneau}>
    ${((modele.evenements || []).length > 0 || editable) && html`<${Panneau} titre="Événements possibles" variante="filet" meta="valent 1 s'ils surviennent, 0 sinon">
      <table class="fu-table"><tbody>${modele.evenements.map((e, i) => html`<tr class=${fausses.includes(e.id) ? "fausse" : ""}>
        <td>${editable ? html`${champ(e.libelle, (t) => majEv(i, { ...e, libelle: t }))}<div class="fu-ids">${champ(e.id, (t) => majEv(i, { ...e, id: t }), "mono")}</div>`
          : html`<strong>${e.libelle}</strong><div class="meta mono">${e.id}</div>`}</td>
        <td><${Curseur} libelle="Probabilité" valeur=${e.probabilite} min=${0} max=${1} pas=${0.01} format=${(p) => pct(p)} surChangement=${(p) => majEv(i, { ...e, probabilite: p })} /></td>
        <td>${statut(e, (x) => majEv(i, x))}</td><td><${Fausse} e=${e} />${suppr("evenements", i)}</td></tr>`)}</tbody></table>
      ${editable && html`<${Bouton} petit variante="secondaire" surClic=${ajouterEv}>+ Ajouter un événement</${Bouton}>`}
    </${Panneau}>`}
    <${Panneau} titre="Calculs" variante="filet" meta="expressions : + − × / **, comparaisons, a if c else b, min, max, racine, exp, log…">
      ${(modele.calculs || []).map((c, i) => html`<div class="fu-calc">${editable
          ? html`<div class="fu-ids">${champ(c.libelle, (t) => majCalc(i, { ...c, libelle: t }), "", "libellé")}${champ(c.id, (t) => majCalc(i, { ...c, id: t }), "mono", "identifiant")}${suppr("calculs", i)}</div>`
          : html`<label><span>${c.libelle || c.id}</span> <span class="mono meta">${c.id} =</span></label>`}
        <input class="dl-saisie mono" value=${c.expression} onChange=${(e) => majCalc(i, { ...c, expression: e.currentTarget.value })} /></div>`)}
      ${editable && html`<${Bouton} petit variante="secondaire" surClic=${ajouterCalc}>+ Ajouter un calcul</${Bouton}>
        <${Selecteur} libelle="Grandeur étudiée (sortie)" valeur=${modele.sortie} options=${sorties.map((x) => ({ valeur: x.id, libelle: `${x.libelle || x.id} (${x.id})` }))}
          surChangement=${(v) => setModele({ ...modele, sortie: v })} />`}
      ${modele.temporel && html`${modele.temporel.etats.map((s, i) => html`<div class="fu-calc"><label><span>${s.libelle} (chaque ${modele.temporel.unite.replace(/s$/, "")})</span> <span class="mono meta">${s.id} ←</span></label>
        <input class="dl-saisie mono" value=${s.evolution} onChange=${(e) => setModele({ ...modele, temporel: { ...modele.temporel, etats: modele.temporel.etats.map((x, k) => (k === i ? { ...x, evolution: e.currentTarget.value } : x)) } })} /></div>`)}`}
      <div class="fu-calc"><label><span>Condition de réussite</span></label>
        <input class="dl-saisie mono" value=${modele.reussite?.expression || ""} onChange=${(e) => setModele({ ...modele, reussite: { ...(modele.reussite || {}), expression: e.currentTarget.value } })} /></div>
      ${editable && html`<div class="fu-calc"><label><span>Ce que signifie « réussir »</span></label>
        ${champ(modele.reussite?.libelle, (t) => setModele({ ...modele, reussite: { ...(modele.reussite || {}), libelle: t } }))}</div>`}
      ${erreurs && html`<${Note} type="attention" titre="Le modèle n'est pas valide.">${erreurs}</${Note}>`}
    </${Panneau}>`;
}

function Fragilite({ res, reference, fausses }) {
  const R = res.resultat, rob = R.robustesse, p = R.reussite;
  if (!p) return null;
  const crit = rob?.hypothese_critique;
  return html`<section class="fu-fragilite" aria-label="Solidité de la conclusion">
    <div class="fu-fragilite-chiffres">
      <div class="fu-cent"><${Chiffre} libelle=${p.libelle} valeur=${Math.round(100 * p.p)} unite="futurs sur 100" format=${(v) => fmt(v, 0)} />
        <p class="meta">entre ${Math.round(100 * p.bas)} et ${Math.round(100 * p.haut)} sur 100 (erreur de tirage seulement)</p>
        <${Graphe} f=${frequences} donnees=${{ p: p.p, bas: p.bas, haut: p.haut }} options=${{ titre: p.libelle, libelleReussite: "réussite", libelleEchec: "échec" }} /></div>
      ${fausses.length > 0 && reference?.reussite && html`<${Chiffre} libelle="Avec les hypothèses d'origine" valeur=${Math.round(100 * reference.reussite.p)} unite="sur 100" format=${(v) => fmt(v, 0)} />`}
      ${crit && html`<${Chiffre} libelle=${"Si « " + crit.libelle + " » était faux"} valeur=${Math.round(100 * crit.p_reussite)} unite="sur 100" format=${(v) => fmt(v, 0)} />`}
    </div>
    <p class="fu-lecon"><strong>${R.enseignement}</strong></p>
    <p>L'intervalle ${pct(p.bas)} – ${pct(p.haut)} ne mesure que l'erreur due au nombre de tirages. Il ne dit rien de la justesse des distributions :
      ${crit ? html` si l'hypothèse « ${crit.libelle} » (<${BadgeStatut} statut=${crit.statut} compact />) était fausse, elle tomberait à <strong>${surCent(crit.p_reussite)}</strong>.` : " aucune hypothèse fragile n'est déclarée."}</p>
    ${rob && html`<p class="meta">${rob.lecture}</p>`}
  </section>`;
}

function Resultats({ res, modele, api, graine, reference }) {
  const R = res.resultat, S = R.sortie;
  const [sob, setSob] = useState(null);
  const calc = (modele.calculs || []).find((c) => c.id === S.id);
  const unite = calc?.unite || modele.temporel?.etats?.find((e) => e.id === S.id) && "" || "";
  const lib = calc?.libelle || modele.temporel?.etats?.find((e) => e.id === S.id)?.libelle || S.id;
  return html`
    <${Panneau} titre=${"Distribution : " + lib} meta=${`${res.tirages.toLocaleString("fr-FR")} futurs · graine ${res.graine}`}>
      <${Graphe} f=${histogramme} donnees=${{ classes: S.histogramme.effectifs.map((n, k) => ({ x0: S.histogramme.bornes[k], x1: S.histogramme.bornes[k + 1], n })) }}
        options=${{ hauteur: 220, quantiles: false, axeX: lib + (unite ? ` (${unite})` : ""), titre: "Distribution de " + lib,
          ...(seuilDe(modele, S.id) ? { seuil: seuilDe(modele, S.id) } : {}),
          ...(reference?.sortie?.histogramme ? { comparaison: { libelle: "si les hypothèses d'origine tiennent",
            classes: reference.sortie.histogramme.effectifs.map((n, k) => ({ x0: reference.sortie.histogramme.bornes[k], x1: reference.sortie.histogramme.bornes[k + 1], n })) } } : {}),
          reperes: R.scenarios.filter((s) => !s.personnalise && s.id !== "intermediaire").map((s) => ({ x: s.valeur, libelle: s.id })) }} />
      <${Fourchette} libelle=${lib} p10=${S.p10} p50=${S.p50} p90=${S.p90} unite=${unite} format=${(v) => fmt(v)} />
      <div class="fu-chiffres">
        <${Chiffre} format=${(v) => fmt(v)} libelle="1 % des pires futurs sous" valeur=${S.p1} unite=${unite} />
        <${Chiffre} format=${(v) => fmt(v)} libelle="Moyenne des 5 % pires" valeur=${S.deficit_5} unite=${unite} />
        <${Chiffre} format=${(v) => fmt(v)} libelle="Extrêmes observés" valeur=${S.min} unite=${unite} />
        <${Chiffre} format=${(v) => fmt(v)} libelle=" " valeur=${S.max} unite=${unite} />
      </div>
      <p class="meta">Les extrêmes observés dépendent du nombre de tirages : ils ne sont pas des bornes.</p>
    </${Panneau}>
    ${R.temporel && html`<${Panneau} titre="Au fil du temps" variante="filet">${Object.entries(R.temporel.etats).map(([id, q]) => html`
      <${Graphe} f=${bandes} donnees=${{ points: q.p50.map((v, t) => ({ x: t + 1, p05: q.p05[t], p25: q.p25[t], p50: v, p75: q.p75[t], p95: q.p95[t] })) }}
        options=${{ hauteur: 240, axeX: R.temporel.unite, axeY: id, titre: "Évolution de " + id }} />`)}</${Panneau}>`}
    <div class="fu-pile">
      <${Panneau} titre="Principaux facteurs d'incertitude" variante="filet" meta="médiane de la sortie quand l'entrée est dans ses 10 % bas / hauts">
        <${Graphe} f=${tornade} donnees=${{ base: R.mediane, barres: R.sensibilite.slice(0, 8).map((d) => ({ nom: d.libelle, bas: d.mediane_si_bas, haut: d.mediane_si_haut })) }}
          options=${{ unite, titre: "Sensibilité" }} />
        <p class="meta">Corrélations de rang : ${R.sensibilite.map((d) => `${d.libelle} ${fmt(d.rho_spearman, 2)}`).join(" · ")}</p>
        <${Bouton} variante="secondaire" petit surClic=${async () => setSob(await api.post("/api/futurs/sobol", { modele, graine, base: 2048 }))}>Calculer les indices de Sobol</${Bouton}>
        ${sob && html`<table class="fu-table"><thead><tr><th>Entrée</th><th>Premier ordre</th><th>Total</th></tr></thead>
          <tbody>${sob.resultat.indices.map((d) => html`<tr><td>${d.libelle}</td><td class="mono">${fmt(d.premier_ordre, 2)}</td><td class="mono">${fmt(d.total, 2)}</td></tr>`)}</tbody></table>
          <p class="meta">${sob.limites[0]} ${sob.avertissements.join(" ")}</p>`}
      </${Panneau}>
      ${R.reussite && html`<${Panneau} titre="Conditions de réussite et d'échec" variante="filet" meta="probabilité de réussite selon chaque entrée">
        <table class="fu-table"><thead><tr><th>Entrée</th><th>Si tiers bas</th><th>Si tiers haut</th><th>Médiane si réussite</th><th>Médiane si échec</th></tr></thead>
        <tbody>${R.sensibilite.map((d) => html`<tr><td>${d.libelle} ${d.statut && html`<${BadgeStatut} statut=${d.statut} compact />`}</td>
          <td class="mono">${pct(d.p_reussite_si_bas)}</td><td class="mono">${pct(d.p_reussite_si_haut)}</td>
          <td class="mono">${fmt(d.mediane_si_reussite)}</td><td class="mono">${fmt(d.mediane_si_echec)}</td></tr>`)}</tbody></table>
        <p class="meta">Pour un événement, « bas » = ne survient pas, « haut » = survient. Ce sont des probabilités conditionnelles dans le modèle, pas des causes établies.</p>
      </${Panneau}>`}
    </div>
    <div class="fu-deux">
      <${Panneau} titre="Scénarios" variante="filet">
        <table class="fu-table"><thead><tr><th>Scénario</th><th>Résultat</th><th>Part des futurs en dessous</th></tr></thead>
        <tbody>${R.scenarios.map((s) => html`<tr><td>${s.libelle}</td><td class="mono">${fmt(s.valeur)} ${unite}${s.reussite === false ? " ✗" : s.reussite ? " ✓" : ""}</td>
          <td class="mono">${pct(s.part_des_futurs_inferieurs)}</td></tr>`)}</tbody></table>
        <p class="meta">« Tout défavorable à la fois » est bien plus rare que le quantile 10 % : regardez la part des futurs en dessous.</p>
      </${Panneau}>
      ${R.evenement_rare && html`<${Panneau} titre=${"Événement rare : " + (R.evenement_rare.libelle || "")} variante="filet">
        <p class="fu-frequence">${frequenceRare(R.evenement_rare.p)}</p>
        <p class="meta">entre ${frequenceRare(R.evenement_rare.bas)} et ${frequenceRare(R.evenement_rare.haut)} (erreur de tirage seulement)</p>
        <p>Observé ${R.evenement_rare.k.toLocaleString("fr-FR")} fois sur ${R.evenement_rare.n.toLocaleString("fr-FR")}.
          ${R.evenement_rare.tirages_pour_10pct ? (R.evenement_rare.tirages_pour_10pct <= R.evenement_rare.n
            ? " Le nombre de tirages suffit pour une erreur relative d'environ 10 %."
            : ` Pour une erreur relative de 10 %, il faudrait environ ${fmt(R.evenement_rare.tirages_pour_10pct)} tirages.`) : ""}
          ${R.evenement_rare.note || ""}</p>
        <p class="meta">Les événements rares sont ceux que la forme des distributions (leurs queues) décide le plus — et ce sont les plus mal connues.</p>
      </${Panneau}>`}
    </div>
    ${R.robustesse && html`<${Panneau} titre="Robustesse de la conclusion : et si une hypothèse était fausse ?" variante="retrait">
      <${Graphe} f=${ecarts} donnees=${{ reference: R.robustesse.p_reference, seuil: 0.5,
        lignes: R.robustesse.hypotheses.map((h) => ({ nom: h.libelle, valeur: h.p_reussite, bascule: h.bascule })) }}
        options=${{ titre: "Probabilité de réussite si chaque hypothèse était fausse", libelleReference: "hypothèses d'origine" }} />
      <details><summary class="meta">Voir le détail</summary>
      <table class="fu-table"><thead><tr><th>Hypothèse</th><th>Statut</th><th>Si elle était fausse</th><th>Probabilité de réussite</th><th>Écart</th><th>Bascule ?</th></tr></thead>
      <tbody>${R.robustesse.hypotheses.map((d) => html`<tr><td>${d.libelle}</td><td>${d.statut ? html`<${BadgeStatut} statut=${d.statut} compact />` : "—"}</td><td class="meta">${d.modification}</td>
        <td class="mono">${pct(d.p_reussite)}</td><td class="mono">${d.ecart >= 0 ? "+" : ""}${fmt(100 * d.ecart, 0)} pts</td><td>${d.bascule ? "oui" : "non"}</td></tr>`)}</tbody></table>
      </details>
      <p class="meta">Référence : ${surCent(R.robustesse.p_reference)} (mêmes futurs tirés, seule la loi de l'hypothèse change). Bascule : la probabilité franchit 50 %.</p>
    </${Panneau}>`}
    <${BlocHypotheses} reponse=${res} />`;
}

// Gabarits de départ pour un modèle à soi (jamais fictifs : ce sont les hypothèses de l'utilisateur).
const GABARITS = {
  simple: (question) => ({
    titre: question || "Mon modèle", question: question || "",
    description: "Gabarit simple : deux grandeurs incertaines, un imprévu possible, un bilan. Renommez, ajoutez, supprimez.",
    variables: [
      { id: "benefice", libelle: "Ce que j'y gagne", unite: "points", distribution: { type: "pert", min: 0, mode: 50, max: 100 }, statut: "intuition",
        justification: "À remplacer par votre estimation : valeur la plus basse plausible, la plus probable, la plus haute." },
      { id: "cout", libelle: "Ce que ça me coûte (temps, argent, effort)", unite: "points", distribution: { type: "pert", min: 20, mode: 40, max: 70 }, statut: "intuition" },
    ],
    evenements: [{ id: "imprevu", libelle: "Un imprévu majeur", probabilite: 0.15, statut: "intuition" }],
    correlations: [],
    calculs: [{ id: "bilan", libelle: "Bilan", expression: "benefice - cout - 30 * imprevu", unite: "points" }],
    sortie: "bilan",
    reussite: { expression: "bilan > 0", libelle: "Le gain dépasse le coût" },
  }),
  minimal: (question) => ({
    titre: question || "Mon modèle", question: question || "", description: "",
    variables: [{ id: "x", libelle: "Grandeur incertaine", unite: "", distribution: { type: "triangulaire", min: 0, mode: 1, max: 2 }, statut: "intuition" }],
    evenements: [], correlations: [],
    calculs: [{ id: "resultat", libelle: "Résultat", expression: "x", unite: "" }],
    sortie: "resultat", reussite: { expression: "resultat > 1", libelle: "Objectif atteint" },
  }),
};

function RetourDossier({ dossier }) {
  return dossier ? html`<${Bouton} variante="discret" href=${"#/dossiers/" + encodeURIComponent(dossier)}>← Retour au dossier</${Bouton}>` : null;
}

// Création d'un modèle à soi, rattaché au dossier s'il y en a un, puis ouverture (#/futurs/<id>).
function Creation({ ctx, dossier, exemples }) {
  const [dos, setDos] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [copie, setCopie] = useState(exemples[0]?.id || "");
  useEffect(() => { if (dossier) ctx.api.get(`/api/dossiers/${encodeURIComponent(dossier)}`).then(setDos).catch((e) => setErreur(String(e.message || e))); }, [dossier]);
  useEffect(() => { if (!copie && exemples[0]) setCopie(exemples[0].id); }, [exemples]);
  const question = dos?.contenu?.question || "";
  const creer = async (contenu) => {
    try {
      const doc = await ctx.api.post("/api/documents/futurs", { ...contenu, dossier: dossier || null });
      if (dossier) await ctx.api.post(`/api/dossiers/${encodeURIComponent(dossier)}/liens`, { genre: "futurs", id: doc.id });
      ctx.naviguer("futurs/" + doc.id);
    } catch (e) { setErreur(String(e.message || e)); }
  };
  const depuisExemple = async () => {
    const m = await ctx.api.get(`/api/futurs/exemples/${copie}`);
    const { fictif, ...reste } = m;
    creer({ ...reste, titre: question || m.titre, question: question || m.question,
      description: `Copie de l'exemple fictif « ${m.titre} », à adapter : ses chiffres ne décrivent pas votre situation.` });
  };
  return html`<${Panneau} titre=${dossier ? "Nouveau modèle pour ce dossier" : "Nouveau modèle"} variante="retrait">
    ${dossier && html`<p>Question du dossier : <strong>${question ? `« ${question} »` : "…"}</strong>. Elle sera reprise dans le modèle, qui sera rattaché au dossier.</p>`}
    <div class="fu-creation">
      <div><h4>Gabarit simple</h4><p class="meta">Ce que j'y gagne, ce que ça coûte, un imprévu possible, et « réussir » = gagner plus que ça ne coûte. Le plus rapide pour démarrer.</p>
        <${Bouton} surClic=${() => creer(GABARITS.simple(question))}>${dossier ? "Nouvelle exploration pour ce dossier" : "Partir du gabarit"}</${Bouton}></div>
      <div><h4>Modèle minimal</h4><p class="meta">Une seule grandeur incertaine : vous construisez le reste.</p>
        <${Bouton} variante="secondaire" surClic=${() => creer(GABARITS.minimal(question))}>Partir de presque rien</${Bouton}></div>
      <div><h4>Copie d'un exemple</h4>
        <${Selecteur} libelle="Exemple (fictif)" valeur=${copie} options=${exemples.map((e) => ({ valeur: e.id, libelle: e.titre }))} surChangement=${setCopie} />
        <${Bouton} variante="secondaire" desactive=${!copie} surClic=${depuisExemple}>Copier et adapter</${Bouton}></div>
    </div>
    ${erreur && html`<${Note} type="attention">${erreur}</${Note}>`}
  </${Panneau}>`;
}

function Futurs({ ctx }) {
  const docId = ctx.route.segments[0] || null;
  const dossierDemande = ctx.route.requete?.get("dossier") || null;
  const modeDoc = !!docId;
  const [exemples, setExemples] = useState([]);
  const [types, setTypes] = useState(null);
  const [choix, setChoix] = useState(memoire.choix || "futurs-atelier-ferrand");
  const [modele, setModele] = useState(modeDoc ? null : memoire.modele || null);
  const [enregistre, setEnregistre] = useState(null); // JSON du dernier état enregistré
  const [fausses, setFausses] = useState(modeDoc ? [] : memoire.fausses || []);
  const [tirages, setTirages] = useState(memoire.tirages || 10000);
  const [graine, setGraine] = useState(memoire.graine ?? 2027);
  const [res, setRes] = useState(null);
  const [reference, setReference] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [erreurDoc, setErreurDoc] = useState(null);
  const [enCours, setEnCours] = useState(false);
  const minuteur = useRef(null);

  useEffect(() => {
    ctx.api.get("/api/futurs/exemples").then(setExemples);
    ctx.api.get("/api/futurs/distributions").then((d) => setTypes(d.types));
  }, []);
  useEffect(() => {
    if (modeDoc) {
      ctx.api.get(`/api/documents/futurs/${encodeURIComponent(docId)}`).then((d) => { setModele(d.contenu); setEnregistre(JSON.stringify(d.contenu)); })
        .catch((e) => setErreurDoc(String(e.message || e)));
    }
  }, [docId]);
  useEffect(() => { if (!modeDoc && (!modele || memoire.choix !== choix)) ctx.api.get(`/api/futurs/exemples/${choix}`).then((m) => { setModele(m); setFausses([]); }); }, [choix]);
  const lancer = async () => {
    if (!modele) return;
    setEnCours(true);
    try {
      const r = await ctx.api.post("/api/futurs/simuler", { modele, tirages, graine, fausses });
      setRes(r); setErreur(null);
      if (fausses.length) {
        const ref = await ctx.api.post("/api/futurs/simuler", { modele, tirages: Math.min(tirages, 5000), graine, bornes_classes: r.resultat.sortie.histogramme.bornes });
        setReference(ref.resultat);
      }
      else setReference(null);
    } catch (e) { setErreur(String(e.message || e).replace(/^POST \S+ : 422 /, "")); } finally { setEnCours(false); }
  };
  const enregistrer = async () => {
    try { const d = await ctx.api.put(`/api/documents/futurs/${encodeURIComponent(docId)}`, modele); setEnregistre(JSON.stringify(d.contenu || modele)); setErreurDoc(null); }
    catch (e) { setErreurDoc(String(e.message || e)); }
  };
  // Relance automatique après modification (léger délai)
  useEffect(() => {
    if (!modeDoc) { Object.assign(memoire, { choix, modele, fausses, tirages, graine }); garder(); }
    clearTimeout(minuteur.current); minuteur.current = setTimeout(lancer, 450);
    return () => clearTimeout(minuteur.current);
  }, [JSON.stringify(modele), JSON.stringify(fausses), tirages, graine]);

  const modifie = modeDoc && modele && enregistre !== JSON.stringify(modele);
  const creation = !modeDoc && dossierDemande;
  const dossier = modeDoc ? modele?.dossier : dossierDemande;
  if (modeDoc && erreurDoc && !modele) return html`<${Page}><${Note} type="attention" titre="Modèle introuvable.">${erreurDoc}</${Note}>
    <${Bouton} variante="discret" href="#/futurs">Future Simulator</${Bouton}></${Page}>`;
  return html`<${Page} largeur="large" classe="fu-page">
    <${EnTete} surtitre=${modeDoc ? "Future Simulator · votre modèle" : "Atelier · simulation Monte-Carlo"} titre="Futurs possibles"
      chapeau=${creation ? "Simuler votre question : choisissez un point de départ, puis remplacez ses hypothèses par les vôtres." : modele?.question || "Explorer des milliers de futurs tirés de vos hypothèses."}
      actions=${html`<${RetourDossier} dossier=${dossier} />`} />
    ${creation && html`<${Creation} ctx=${ctx} dossier=${dossierDemande} exemples=${exemples} />`}
    ${!creation && html`<div class="fu-barre">
      ${modeDoc
        ? html`<${Bouton} surClic=${enregistrer} desactive=${!modifie}>${modifie ? "Enregistrer" : "Enregistré"}</${Bouton}>
            ${modifie && html`<span class="meta">modifications non enregistrées</span>`}`
        : html`<${Selecteur} libelle="Exemple (fictif)" valeur=${choix} options=${exemples.map((e) => ({ valeur: e.id, libelle: e.titre }))} surChangement=${setChoix} />`}
      <${Curseur} libelle="Futurs tirés" valeur=${tirages} min=${1000} max=${50000} pas=${1000} surChangement=${setTirages} />
      <${ChampTexte} libelle="Graine" type="number" valeur=${graine} surChangement=${(v) => setGraine(Math.max(0, Math.floor(v || 0)))} />
      <${Bouton} surClic=${lancer} desactive=${enCours} variante=${modeDoc ? "secondaire" : "principal"}>${enCours ? "Calcul…" : "Relancer"}</${Bouton}>
      ${!modeDoc && html`<${Bouton} variante="discret" surClic=${() => { memoire.choix = null; ctx.api.get(`/api/futurs/exemples/${choix}`).then((m) => { setModele(m); setFausses([]); }); }}>Rétablir l'exemple</${Bouton}>`}
      ${!modeDoc && html`<${Bouton} variante="secondaire" surClic=${() => ctx.naviguer("futurs?nouveau=1")}>Nouveau modèle</${Bouton}>`}
    </div>`}
    ${!modeDoc && !creation && ctx.route.requete?.get("nouveau") && html`<${Creation} ctx=${ctx} dossier=${null} exemples=${exemples} />`}
    ${erreurDoc && html`<${Note} type="attention">${erreurDoc}</${Note}>`}
    ${!creation && modele?.description && html`<p class="meta">${modele.description}</p>`}
    ${!creation && res && html`<${Fragilite} res=${res} reference=${reference} fausses=${fausses} />`}
    ${!creation && html`<div class="fu-colonnes">
      <div>${modele && types && html`<${Modele} modele=${modele} setModele=${setModele} types=${types} fausses=${fausses} setFausses=${setFausses} erreurs=${erreur} editable=${modeDoc} />`}</div>
      <div>${res ? html`<${Resultats} res=${res} modele=${modele} api=${ctx.api} graine=${graine} reference=${fausses.length ? reference : null} />` : html`<p class="meta">${erreur ? "Corrigez le modèle pour relancer la simulation." : "Calcul en cours…"}</p>`}</div>
    </div>`}
  </${Page}>`;
}

export function monter(racine, ctx) {
  if (!document.getElementById("fu-style")) {
    const l = document.createElement("link"); l.id = "fu-style"; l.rel = "stylesheet"; l.href = "/web/modules/futurs/futurs.css"; document.head.appendChild(l);
  }
  render(html`<${Futurs} ctx=${ctx} />`, racine);
  return () => render(null, racine);
}
