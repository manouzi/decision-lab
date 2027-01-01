// Decision Studio : structurer une décision, comparer des méthodes, voir ce qui
// ferait changer le choix. Routes : #/studio, #/studio/exemple/<nom>, #/studio/<id>, #/studio/nouvelle
import { render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Page, EnTete, Panneau, Note, ChampTexte } from "@ui/composants.js";
import { html, copie, ListeTextes, Onglets, Bouton, creerRattache, RetourDossier } from "./commun.js";
import { Matrice, chargerStyleStudio } from "./matrice.js";
import { Comparaison, Sensibilite, EtSi, AlerteRedondance } from "./vues-analyse.js";
import { Incertitude, Arbre, CoutBenefice, Paires } from "./vues-incertitude.js";

const VIDE = () => ({
  fictif: true, question: "", objectif: "", horizon: "", contexte: "",
  options: [{ id: "o1", libelle: "Option 1", reversible: true }, { id: "o2", libelle: "Option 2", reversible: true }],
  criteres: [{ id: "c1", libelle: "Critère 1", sens: "max", poids: 1, nature: "quantitatif" }],
  evaluations: {}, valeurs: [], incertitudes: [], hypotheses: [], consequences: [],
});

const ONGLETS = [
  ["cadrage", "Cadrage"], ["structure", "Options et critères"], ["matrice", "Matrice"],
  ["methodes", "Méthodes"], ["sensibilite", "Sensibilité"], ["etsi", "Et si… ?"],
  ["incertitude", "Sous incertitude"], ["arbre", "Arbre"], ["cb", "Coût-bénéfice"], ["paires", "Comparaisons par paires"],
];

const nouvelId = (prefixe, existants) => { let k = existants.length + 1; while (existants.includes(prefixe + k)) k++; return prefixe + k; };

function Cadrage({ d, maj }) {
  const champ = (cle, lib, long = false) => html`<${ChampTexte} libelle=${lib} valeur=${d[cle] || ""} multiligne=${long} lignes=${3}
    onChange=${(e) => maj((x) => { x[cle] = e.currentTarget.value; })} />`;
  const liste = (cle, lib, aide) => html`<div class="studio-champ"><span>${lib}</span><span class="studio-petit">${aide}</span>
    <${ListeTextes} valeurs=${d[cle] || []} changer=${(v) => maj((x) => { x[cle] = v; })} /></div>`;
  return html`<div class="studio-grille">
    <div class="studio-panneau">
      ${champ("question", "Question")}${champ("objectif", "Objectif", true)}${champ("horizon", "Horizon temporel")}${champ("contexte", "Contexte", true)}
    </div>
    <div class="studio-panneau">
      ${liste("valeurs", "Valeurs", "Ce à quoi vous tenez, qui ne se mesure pas forcément.")}
      ${liste("incertitudes", "Incertitudes", "Ce que vous ne savez pas et qui pourrait tout changer.")}
      ${liste("hypotheses", "Hypothèses", "Ce que vous supposez vrai pour raisonner.")}
      ${liste("consequences", "Conséquences envisagées", "Effets directs et indirects, y compris indésirables.")}
    </div></div>`;
}

function Structure({ d, maj }) {
  const ids = d.options.map((o) => o.id), cids = d.criteres.map((c) => c.id);
  return html`<div class="studio-panneau">
    <h2 style="margin-top:0">Options</h2>
    <table class="studio-table"><thead><tr><th>Libellé</th><th>Description</th><th>Réversible ?</th><th></th></tr></thead><tbody>
      ${d.options.map((o, i) => html`<tr>
        <td><input style="min-width:200px" value=${o.libelle} onChange=${(e) => maj((x) => { x.options[i].libelle = e.target.value; })} /></td>
        <td><input value=${o.description || ""} onChange=${(e) => maj((x) => { x.options[i].description = e.target.value; })} /></td>
        <td><select class="dl-saisie" value=${o.reversible === false ? "non" : "oui"} onChange=${(e) => maj((x) => { x.options[i].reversible = e.target.value === "oui"; })}>
          <option value="oui">réversible</option><option value="non">difficilement réversible</option></select></td>
        <td><button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" disabled=${d.options.length <= 2} onClick=${() => maj((x) => { x.options.splice(i, 1); delete x.evaluations[o.id]; })}>retirer</button></td></tr>`)}
    </tbody></table>
    <button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" onClick=${() => maj((x) => { x.options.push({ id: nouvelId("o", ids), libelle: "Nouvelle option", reversible: true }); })}>+ option</button>
    <h2>Critères</h2>
    <p class="studio-petit">Une <strong>contrainte</strong> élimine les options qui ne la respectent pas (c'est une limite). Un <strong>poids</strong> dit l'importance relative (c'est une préférence).
      Un critère qualitatif ne reçoit jamais de nombre ; un critère ordinal n'entre dans la somme pondérée que si vous acceptez explicitement de traiter ses niveaux comme également espacés.</p>
    <div style="overflow-x:auto"><table class="studio-table"><thead><tr><th>Libellé</th><th>Nature</th><th>Sens</th><th>Poids</th><th>Unité / niveaux</th><th>Contrainte éliminatoire</th><th>Seuil « suffisant »</th><th>Priorité</th><th></th></tr></thead><tbody>
      ${d.criteres.map((c, j) => html`<tr>
        <td><input style="min-width:180px" value=${c.libelle} onChange=${(e) => maj((x) => { x.criteres[j].libelle = e.target.value; })} /></td>
        <td><select class="dl-saisie" value=${c.nature} onChange=${(e) => maj((x) => { x.criteres[j].nature = e.target.value; if (e.target.value === "ordinal" && !x.criteres[j].echelle) x.criteres[j].echelle = ["faible", "moyen", "élevé"]; })}>
          <option value="quantitatif">quantitatif</option><option value="ordinal">ordinal</option><option value="qualitatif">qualitatif</option></select>
          ${c.nature === "ordinal" ? html`<label class="studio-petit" style="display:block"><input type="checkbox" checked=${!!c.conversion_numerique}
            onChange=${(e) => maj((x) => { x.criteres[j].conversion_numerique = e.target.checked; })} /> niveaux également espacés (conversion numérique)</label>` : null}</td>
        <td>${c.nature === "qualitatif" ? "—" : html`<select value=${c.sens} onChange=${(e) => maj((x) => { x.criteres[j].sens = e.target.value; })}>
          <option value="max">plus = mieux</option><option value="min">moins = mieux</option></select>`}</td>
        <td>${c.nature === "qualitatif" ? "—" : html`<input type="number" min="0" step="0.05" value=${c.poids ?? 0} onChange=${(e) => maj((x) => { x.criteres[j].poids = Math.max(0, Number(e.target.value) || 0); })} />`}</td>
        <td>${c.nature === "ordinal" ? html`<input value=${(c.echelle || []).join(" < ")} title="Niveaux du plus bas au plus haut, séparés par <"
            onChange=${(e) => maj((x) => { x.criteres[j].echelle = e.target.value.split("<").map((s) => s.trim()).filter(Boolean); })} />`
          : c.nature === "quantitatif" ? html`<input value=${c.unite || ""} onChange=${(e) => maj((x) => { x.criteres[j].unite = e.target.value; })} />` : "—"}</td>
        <td>${c.nature === "qualitatif" ? "—" : html`<span style="display:flex;gap:4px">
          <select class="dl-saisie" value=${c.contrainte ? c.contrainte.operateur : ""} onChange=${(e) => maj((x) => { x.criteres[j].contrainte = e.target.value ? { ...(c.contrainte || { seuil: 0 }), operateur: e.target.value } : null; })}>
            <option value="">aucune</option><option value=">=">≥</option><option value="<=">≤</option><option value=">">${">"}</option><option value="<">${"<"}</option></select>
          ${c.contrainte ? html`<input value=${c.contrainte.seuil} onChange=${(e) => maj((x) => { const v = e.target.value; x.criteres[j].contrainte.seuil = c.nature === "ordinal" ? v : Number(v); })} />` : null}</span>`}</td>
        <td>${c.nature === "qualitatif" ? "—" : html`<input value=${c.aspiration ?? ""} onChange=${(e) => maj((x) => { const v = e.target.value; x.criteres[j].aspiration = v === "" ? null : c.nature === "ordinal" ? v : Number(v); })} />`}</td>
        <td>${c.nature === "qualitatif" ? "—" : html`<input type="number" min="1" step="1" value=${c.priorite ?? ""} onChange=${(e) => maj((x) => { x.criteres[j].priorite = e.target.value === "" ? null : Number(e.target.value); })} />`}</td>
        <td><button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" disabled=${d.criteres.length <= 1} onClick=${() => maj((x) => { x.criteres.splice(j, 1); Object.values(x.evaluations).forEach((ev) => delete ev[c.id]); })}>retirer</button></td></tr>`)}
    </tbody></table></div>
    <button class="dl-bouton dl-bouton--secondaire dl-bouton--petit" onClick=${() => maj((x) => { x.criteres.push({ id: nouvelId("c", cids), libelle: "Nouveau critère", sens: "max", poids: 0, nature: "quantitatif" }); })}>+ critère</button>
  </div>`;
}

const dateCourte = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
};

const EXPERIENCES = [
  ["collectif", "Expérience 4", "Quand chacun optimise pour soi"],
  ["cooperation", "Expérience 8", "Coopérer ou trahir, quand on se recroise"],
  ["information", "Expérience 9", "Décider vite, ou chercher encore ?"],
];

function Accueil({ ctx }) {
  const [exemples, setEx] = useState([]);
  const [docs, setDocs] = useState([]);
  const [dos, setDos] = useState(null);
  const [erreur, setErreur] = useState(null);
  const dossier = ctx.route.requete.get("dossier");
  useEffect(() => {
    ctx.api.get("/api/decision/exemples").then(setEx).catch(() => {});
    ctx.api.get("/api/documents/decision").then(setDocs).catch(() => {});
    if (dossier) ctx.api.get(`/api/dossiers/${encodeURIComponent(dossier)}`).then(setDos).catch((e) => setErreur(String(e.message || e)));
  }, [dossier]);
  const ex = exemples[0];
  // Avec un dossier : la décision est créée tout de suite, rattachée, puis ouverte (#/studio/<id>).
  const creer = async (contenu) => {
    try { ctx.naviguer("studio/" + await creerRattache(ctx.api, "decision", contenu, dossier)); }
    catch (e) { setErreur(String(e.message || e)); }
  };
  const depuisDossier = () => {
    const c = (dos && dos.contenu) || {};
    return { ...VIDE(), fictif: c.fictif !== false, question: c.question || "", objectif: c.objectif || "", horizon: c.horizon || "", contexte: c.contexte || "" };
  };
  const nouvelle = () => (dossier ? creer(depuisDossier()) : ctx.naviguer("studio/nouvelle"));
  const copieExemple = async () => creer(await ctx.api.get(`/api/decision/exemples/${encodeURIComponent(ex.nom)}`));
  return html`<${Page} classe="studio">
    <${EnTete} surtitre="Atelier · Decision Studio" titre="Regarder une décision sous plusieurs angles"
      chapeau="Aucune méthode ne décide à votre place. Chacune montre ce qu'impliquent vos critères, vos poids et vos contraintes, et ce qui devrait changer pour que vous choisissiez autrement."
      actions=${html`${dossier ? html`<${RetourDossier} dossier=${dossier} />` : null}<${Bouton} surClic=${nouvelle}>${dossier ? "Nouvelle décision pour ce dossier" : "Nouvelle décision"}</${Bouton}>`} />
    ${dossier ? html`<${Note} titre="Rattachement.">La décision créée sera rattachée au dossier ${dos ? html`« ${dos.contenu.question} »` : dossier} ; sa question, son objectif, son horizon et son contexte seront repris.</${Note}>` : null}
    ${erreur ? html`<${Note} type="attention">${erreur}</${Note}>` : null}
    <div class="studio-accueil">
      <div>
        ${ex ? html`<${Panneau} variante="filet">
          <div class="surtitre">Pour commencer : un exemple complet</div>
          <p class="studio-prose" style="margin:var(--e-3) 0">${ex.question}</p>
          <p class="meta">${ex.titre} · personnage et chiffres fictifs · évaluations issues d'une simulation</p>
          <div class="studio-barre">
            ${dossier ? html`<${Bouton} variante="secondaire" surClic=${copieExemple}>Partir d'une copie de l'exemple, rattachée au dossier</${Bouton}>`
              : html`<${Bouton} href=${"#/studio/exemple/" + ex.nom + "?vue=cadrage"}>Ouvrir par le cadrage</${Bouton}>
            <${Bouton} variante="secondaire" href=${"#/studio/exemple/" + ex.nom}>Aller à la matrice</${Bouton}>`}
          </div>
        </${Panneau}>` : null}
        <h2 class="studio-titre-section">Décisions enregistrées</h2>
        ${docs.length ? html`<ul class="studio-liste">${docs.map((x) => html`<li><a href=${"#/studio/" + x.id}>
            <span class="studio-liste-titre">${x.contenu.question || x.contenu.titre || x.id}</span>
            <span class="meta">${x.contenu.titre && x.contenu.question ? x.contenu.titre + " · " : ""}révision ${x.revision}${x.modifie ? " · " + dateCourte(x.modifie) : ""}</span></a></li>`)}</ul>`
          : html`<p class="meta">Aucune pour l'instant. Partez de l'exemple, ou d'une page blanche avec « Nouvelle décision ».</p>`}
        ${exemples.length > 1 ? html`<h2 class="studio-titre-section">Autres exemples</h2>
          <ul class="studio-liste">${exemples.slice(1).map((e) => html`<li><a href=${"#/studio/exemple/" + e.nom}>
            <span class="studio-liste-titre">${e.question || e.titre}</span><span class="meta">${e.titre} · fictif</span></a></li>`)}</ul>` : null}
        <h2 class="studio-titre-section">Expériences</h2>
        <ul class="studio-liste">${EXPERIENCES.map(([id, num, titre]) => html`<li><a href=${"#/studio/experience/" + id}>
          <span class="studio-liste-titre">${titre}</span><span class="meta">${num} · prédire, simuler, comparer</span></a></li>`)}</ul>
      </div>
      <aside>
        <h2 class="studio-titre-section studio-titre-section--aside">Par où commencer ?</h2>
        <ol class="studio-etapes studio-prose">
          <li><strong>Cadrer</strong> : quelle est la vraie question, pour quel horizon, et qu'est-ce qui compte pour vous ?</li>
          <li><strong>Séparer</strong> ce qui est inacceptable (une contrainte) de ce que vous préférez (un poids).</li>
          <li><strong>Prédire</strong> l'option qui sortira en tête avant de regarder les calculs.</li>
          <li><strong>Chercher</strong> ce qui devrait changer pour que votre choix bascule : c'est là que se trouve la décision.</li>
        </ol>
      </aside>
    </div>
  </${Page}>`;
}

function Studio({ ctx, depart, idInitial, revisionInitiale }) {
  const [d, setD] = useState(depart);
  const [id, setId] = useState(idInitial);
  const [rev, setRev] = useState(revisionInitiale);
  const [modifie, setModifie] = useState(false);
  const [onglet, setOnglet] = useState(ctx.route.requete.get("vue") || "matrice");
  const [par, setPar] = useState({ tirages: 5000, graine: 12345, mode: "autour", seuil_concordance: 0.7, seuil_discordance: 0.3, tolerance: 0.05 });
  const [analyse, setAnalyse] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [message, setMessage] = useState("");
  const jeton = useRef(0);

  useEffect(() => {
    const k = ++jeton.current;
    const t = setTimeout(() => {
      ctx.api.post("/api/decision/analyse", { decision: d, parametres: par })
        .then((r) => { if (k === jeton.current) { setAnalyse(r); setErreur(null); } })
        .catch((e) => { if (k === jeton.current) { setErreur(String(e.message || e)); setAnalyse(null); } });
    }, 250);
    return () => clearTimeout(t);
  }, [JSON.stringify(d.options), JSON.stringify(d.criteres), JSON.stringify(d.evaluations), JSON.stringify(par)]);

  const changer = (nd) => { setD(nd); setModifie(true); };
  const maj = (f) => { const x = copie(d); f(x); changer(x); };
  const enregistrer = async () => {
    try {
      const r = id ? await ctx.api.put(`/api/documents/decision/${id}`, d) : await ctx.api.post("/api/documents/decision", d);
      if (!id && d.dossier) await ctx.api.post(`/api/dossiers/${encodeURIComponent(d.dossier)}/liens`, { genre: "decision", id: r.id });
      setId(r.id); setRev(r.revision); setModifie(false); setMessage(`Enregistré (révision ${r.revision}).`);
      if (!id) history.replaceState(null, "", `#/studio/${r.id}`);
    } catch (e) { setMessage("Échec de l'enregistrement : " + e.message); }
  };
  const vue = {
    cadrage: () => html`<${Cadrage} d=${d} maj=${maj} />`,
    structure: () => html`<${Structure} d=${d} maj=${maj} />`,
    matrice: () => html`<div class="studio-panneau"><${Matrice} decision=${d} lectureSeule=${false} surChangement=${changer} /></div>
      ${d.hypotheses && d.hypotheses.length ? html`<div class="studio-hyp"><strong>Hypothèses de la décision</strong><ul>${d.hypotheses.map((x) => html`<li>${x}</li>`)}</ul></div>` : null}`,
    methodes: () => html`<${Comparaison} decision=${d} analyse=${analyse} parametres=${par} changerParametres=${(p) => setPar({ ...par, ...p })} />`,
    sensibilite: () => html`<${Sensibilite} decision=${d} analyse=${analyse} parametres=${par} changerParametres=${(p) => setPar({ ...par, ...p })} />`,
    etsi: () => html`<${EtSi} decision=${d} analyse=${analyse} />`,
    incertitude: () => html`<${Incertitude} decision=${d} changer=${changer} />`,
    arbre: () => html`<${Arbre} decision=${d} changer=${changer} />`,
    cb: () => html`<${CoutBenefice} decision=${d} changer=${changer} />`,
    paires: () => html`<${Paires} decision=${d} changer=${changer} />`,
  }[onglet];
  const surtitre = ["Decision Studio", d.fictif ? "données fictives" : null, d.personnage].filter(Boolean).join(" · ");
  return html`<${Page} largeur="large" classe="studio">
    <${EnTete} surtitre=${surtitre} titre=${d.titre || d.question || "Décision sans titre"} chapeau=${d.titre && d.question ? d.question : null}
      actions=${html`${d.dossier ? html`<${RetourDossier} dossier=${d.dossier} />` : html`<${Bouton} variante="discret" href="#/studio">Toutes les décisions</${Bouton}>`}
        <${Bouton} variante="secondaire" surClic=${enregistrer}>${id ? "Enregistrer une nouvelle révision" : "Enregistrer"}</${Bouton}>`}>
      <p class="meta" aria-live="polite">${modifie ? "Modifications non enregistrées." : id ? `Révision ${rev}.` : "Pas encore enregistrée."} ${message}</p>
    </${EnTete}>
    <${Onglets} onglets=${ONGLETS} actif=${onglet} choisir=${setOnglet} />
    ${erreur ? html`<${Note} type="attention">${erreur}</${Note}>` : null}
    ${onglet === "matrice" || onglet === "structure" ? html`<${AlerteRedondance} analyse=${analyse} />` : null}
    ${vue ? vue() : null}
  </${Page}>`;
}

export async function monter(racine, ctx) {
  chargerStyleStudio();
  const [a, b] = ctx.route.segments;
  let contenu;
  try {
    if (!a) { render(html`<${Accueil} ctx=${ctx} />`, racine); return () => render(null, racine); }
    if (a === "experience") {
      const m = await import(`./experiences/exp-${b}.js`);
      return m.monterExperience(racine, ctx);
    }
    if (a === "nouvelle") contenu = html`<${Studio} ctx=${ctx} depart=${{ ...VIDE(), dossier: ctx.route.requete.get("dossier") || null }} idInitial=${null} revisionInitiale=${null} />`;
    else if (a === "exemple") {
      const ex = await ctx.api.get(`/api/decision/exemples/${encodeURIComponent(b)}`);
      contenu = html`<${Studio} ctx=${ctx} depart=${ex} idInitial=${null} revisionInitiale=${null} />`;
    } else {
      const doc = await ctx.api.get(`/api/documents/decision/${encodeURIComponent(a)}`);
      contenu = html`<${Studio} ctx=${ctx} depart=${doc.contenu} idInitial=${doc.id} revisionInitiale=${doc.revision} />`;
    }
  } catch (e) {
    contenu = html`<${Page} classe="studio"><${EnTete} surtitre="Decision Studio" titre="Décision introuvable" />
      <${Note} type="attention">Impossible d'ouvrir cette décision : ${String(e.message || e)}</${Note}><p><a href="#/studio">Retour au Studio</a></p></${Page}>`;
  }
  render(contenu, racine);
  return () => render(null, racine);
}
