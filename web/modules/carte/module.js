// System Mapper — module « carte » (propriété : direction artistique pour l'interface).
// Routes : #/carte (liste) · #/carte/nouvelle?dossier=ID · #/carte/<id>
// Stockage : /api/documents/carte (documents versionnés). Analyse : POST /api/carte/analyse
// (fournie par la modélisation), affichée avec ses limites.
import { render } from "preact";
import { useState, useEffect, useRef, useCallback } from "preact/hooks";
import { html, Page, EnTete, Bouton, ChampTexte, Selecteur, BadgeStatut, GlypheStatut, Note, STATUTS, CONFIANCES } from "@ui/composants.js";
import { monterCarte, normaliser, TYPES_NOEUDS, TYPES_LIENS, STATUTS_NOEUDS, STATUTS_LIENS, INTENSITES, UNITES_DELAI } from "./vue-carte.js";

const GENRE = "carte";

// ───────── Utilitaires ─────────
function telecharger(nom, objet) {
  const blob = new Blob([JSON.stringify(objet, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function lireFichierJson() {
  return new Promise((ok, ko) => {
    const i = document.createElement("input");
    i.type = "file"; i.accept = "application/json,.json";
    i.onchange = () => {
      const f = i.files[0]; if (!f) return ko(new Error("aucun fichier"));
      f.text().then((t) => {
        try {
          const j = JSON.parse(t);
          const c = j.contenu && j.contenu.noeuds ? j.contenu : j; // accepte un document exporté ou une carte nue
          if (!Array.isArray(c.noeuds)) throw new Error("le fichier ne contient pas de liste « noeuds »");
          ok(c);
        } catch (e) { ko(e); }
      }, ko);
    };
    i.click();
  });
}
const nomFichier = (titre) => "carte-" + (titre || "sans-titre").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) + ".json";

/** Adapte la réponse de /api/carte/analyse (enveloppe CONTRATS §2) au format d'affichage. */
export function adapterAnalyse(reponse, carte) {
  if (!reponse) return null;
  const r = reponse.resultat || reponse;
  const liensPar = new Map(carte.liens.map((l) => [l.source + "→" + l.cible, l.id]));
  const compteur = { R: 0, B: 0, "?": 0 };
  const semaines = (v) => (v == null ? null : v >= 8 ? `≈ ${Math.round(v / 4.33)} mois` : `≈ ${Math.round(v * 10) / 10} sem.`);
  const boucles = (r.boucles || []).map((b, i) => {
    const noeuds = (b.noeuds || b.chemin || []).map(String);
    const t = String(b.type || "").toUpperCase();
    const type = t === "R" ? "R" : t === "B" ? "B" : "?";
    let liens = (b.liens || []).map(String);
    if (!liens.length && noeuds.length) liens = noeuds.map((n, j) => liensPar.get(n + "→" + noeuds[(j + 1) % noeuds.length])).filter(Boolean);
    compteur[type] += 1;
    const d = b.delai_total;
    return { id: b.id || "b" + i + "-" + noeuds.join("-"), type, libelle: type + compteur[type], noeuds, liens,
      delai_total: typeof d === "number" ? semaines(d) : d && typeof d === "object" ? `${d.valeur} ${d.unite}` : d || null,
      avec_delai: d != null, delais_manquants: b.delais_manquants || 0, fragile: b.statut_plus_fragile || null,
      limites: b.limites || [], explication: typeof b.explication === "string" ? b.explication : "" };
  });
  const versNoeud = (x) => (typeof x === "string" ? { noeud: x } : { ...x, noeud: String(x.noeud ?? x.id ?? x.ref) });
  const lpm = r.limites_par_mecanisme || {};
  return {
    boucles,
    goulots: (r.goulots || []).map((x) => ({ ...versNoeud(x), raison: x.raison || (x.intermediarite != null ? `intermédiarité ${x.intermediarite} · ${x.entrees ?? "?"} entrées, ${x.sorties ?? "?"} sorties` : "") })),
    leviers: (r.leviers || r.points_de_levier || []).map((x) => ({ ...versNoeud(x), raison: x.raison || (x.raisons || []).join(", ") })),
    dependances: (r.dependances_critiques || r.dependances || []).map((x) => ({ ...versNoeud(x), raison: x.raison || (x.objectifs_touches?.length ? `coupe ${x.paires_coupees === 1 ? "1 chemin" : (x.paires_coupees ?? "des") + " chemins"} vers ${x.objectifs_touches.join(", ")}` : "") })),
    effets: (r.effets_indirects || []).map((e) => (typeof e === "string" ? e : e.exemple ? `${e.exemple.join(" → ")} (${e.polarite === 1 ? "+" : e.polarite === -1 ? "−" : "signe indéterminé"}${e.nb_chemins > 1 ? ", " + e.nb_chemins + " chemins" : ""})` : e.description || "")),
    limitesPar: { boucles: lpm.boucles || [], leviers: lpm.leviers || [], goulots: lpm.goulots || [], dependances: lpm.dependances || [], effets: lpm.effets_indirects || [] },
    rappel: r.rappel || null,
    hypotheses: reponse.hypotheses || [], limites: reponse.limites || [], avertissements: reponse.avertissements || [],
    maillon_faible: reponse.maillon_faible || null,
  };
}

// ───────── Icônes de la palette ─────────
const ICONES = {
  selection: html`<svg viewBox="0 0 20 20"><path d="M5 3 L15 10 L10.5 11 L13 16.5 L11 17.3 L8.6 11.8 L5 15 Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>`,
  noeud: html`<svg viewBox="0 0 20 20"><rect x="3" y="5" width="14" height="10" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M10 8v4M8 10h4" stroke="currentColor" stroke-width="1.4"/></svg>`,
  lien: html`<svg viewBox="0 0 20 20"><circle cx="4.5" cy="14.5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6.5 12.5 Q10 5 15.5 5.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M12.5 3.5 L16 5.6 L13 8" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>`,
  ajuster: html`<svg viewBox="0 0 20 20"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>`,
  supprimer: html`<svg viewBox="0 0 20 20"><path d="M5 6h10M8 6V4h4v2M6.5 6l.8 10h5.4l.8-10" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>`,
};
const FORMES_APERCU = {
  composant: html`<rect x="2" y="4" width="60" height="20"/>`,
  acteur: html`<rect x="2" y="4" width="60" height="20" rx="10"/>`,
  ressource: html`<path d="M9 4 H55 L62 14 L55 24 H9 L2 14 Z"/>`,
  variable: html`<rect x="2" y="4" width="60" height="20" rx="5" style="fill:var(--fond)"/>`,
  objectif: html`<g><rect x="2" y="4" width="60" height="20"/><rect x="5" y="7" width="54" height="14" style="stroke-width:.8"/></g>`,
  contrainte: html`<g><rect x="2" y="4" width="60" height="20"/><path d="M2 8 L6 4 M2 14 L8 8 M2 20 L8 14 M4 24 L8 20" style="stroke-width:1"/></g>`,
  evenement: html`<path d="M8 4 H56 L62 10 V18 L56 24 H8 L2 18 V10 Z"/>`,
  stock: html`<rect x="2" y="4" width="60" height="20" style="stroke-width:2.6;fill:var(--surface-2)"/>`,
  flux: html`<rect x="2" y="4" width="60" height="20" rx="10" style="fill:var(--fond)"/>`,
};

// ───────── Panneau : propriétés d'un nœud ─────────
function ProprietesNoeud({ n, maj, supprimer, analyse, focaliser, nouveau }) {
  const refLibelle = useRef(null);
  useEffect(() => { if (nouveau && refLibelle.current) { const i = refLibelle.current.querySelector("input"); if (i) { i.focus(); i.select(); } } }, [n.id]);
  const sortir = (e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); e.currentTarget.blur(); } };
  const champ = (cle) => (v) => maj({ ...n, [cle]: v });
  const boucles = (analyse?.boucles || []).filter((b) => b.noeuds.includes(n.id));
  const levier = (analyse?.leviers || []).find((x) => x.noeud === n.id);
  const goulot = (analyse?.goulots || []).find((x) => x.noeud === n.id);
  return html`<div>
    <div class="surtitre">${TYPES_NOEUDS[n.type]}</div>
    <h3>${n.libelle || "Sans nom"}</h3>
    <div ref=${refLibelle}><${ChampTexte} libelle="Libellé" valeur=${n.libelle} surChangement=${champ("libelle")} onKeyDown=${sortir} aide=${nouveau ? "Nommez-le, puis Entrée." : null} /></div>
    <div class="deux">
      <${Selecteur} libelle="Type" valeur=${n.type} surChangement=${champ("type")} options=${Object.entries(TYPES_NOEUDS).map(([valeur, libelle]) => ({ valeur, libelle }))} />
      <${Selecteur} libelle="Statut" valeur=${n.statut} surChangement=${champ("statut")} options=${STATUTS_NOEUDS.map((s) => ({ valeur: s, libelle: STATUTS[s].libelle }))} />
    </div>
    <div style="margin:-4px 0 12px"><${BadgeStatut} statut=${n.statut} /></div>
    <${ChampTexte} libelle="Description" multiligne lignes=${3} valeur=${n.description || ""} surChangement=${champ("description")} aide="Ce que représente ce composant, comment on le constate." />
    <div class="deux">
      <${ChampTexte} libelle="Valeur" valeur=${n.valeur ?? ""} surChangement=${(v) => maj({ ...n, valeur: v === "" ? null : isNaN(Number(v)) ? v : Number(v) })} />
      <${ChampTexte} libelle="Unité" valeur=${n.unite ?? ""} surChangement=${(v) => maj({ ...n, unite: v || null })} />
    </div>
    <${ChampTexte} libelle="Groupe (région de la carte)" valeur=${n.groupe ?? ""} surChangement=${(v) => maj({ ...n, groupe: v.trim() ? v : null })} aide="Les nœuds d'un même groupe forment une région, lisible en vue globale." />
    ${(boucles.length || levier || goulot) && html`<div class="section"><h4>Dans l'analyse</h4>
      ${boucles.map((b) => html`<div class="meta">Boucle ${b.libelle} (${b.type === "R" ? "amplificatrice" : "stabilisatrice"})</div>`)}
      ${levier && html`<div class="meta">Point de levier candidat${levier.raison ? " : " + levier.raison : ""}</div>`}
      ${goulot && html`<div class="meta">Goulot d'étranglement possible${goulot.raison ? " : " + goulot.raison : ""}</div>`}
    </div>`}
    <div class="section" style="display:flex;gap:8px;flex-wrap:wrap">
      <${Bouton} variante="secondaire" petit surClic=${() => focaliser(n.id)}>Explorer ce composant</${Bouton}>
      <${Bouton} variante="discret" petit surClic=${supprimer}>Supprimer le nœud</${Bouton}>
    </div>
  </div>`;
}

// ───────── Panneau : propriétés d'un lien ─────────
function ProprietesLien({ l, carte, maj, supprimer, inverser }) {
  const a = carte.noeuds.find((n) => n.id === l.source), b = carte.noeuds.find((n) => n.id === l.cible);
  const champ = (cle) => (v) => maj({ ...l, [cle]: v });
  const seg = (valeurs, courant, surClic, cls = "") => html`<div class=${"carte-segments " + cls} role="group">${valeurs.map(([v, lib, titre]) => html`
    <button type="button" aria-pressed=${courant === v ? "true" : "false"} title=${titre || lib} onClick=${() => surClic(v)}>${lib}</button>`)}</div>`;
  return html`<div>
    <div class="surtitre">Relation · ${TYPES_LIENS[l.type] || l.type}</div>
    <p class="carte-relation">${a?.libelle}<span class="fleche">→</span>${b?.libelle}</p>
    <div class="dl-champ"><span class="dl-libelle">Polarité</span>
      ${seg([[1, "+", "Même sens : si la cause augmente, l'effet augmente"], [-1, "−", "Sens opposé : si la cause augmente, l'effet diminue"], [null, "?", "Polarité inconnue"]], l.polarite ?? null, champ("polarite"), "polarite")}
      <span class="aide">${l.polarite === 1 ? "Si « " + a?.libelle + " » augmente, « " + b?.libelle + " » tend à augmenter." : l.polarite === -1 ? "Si « " + a?.libelle + " » augmente, « " + b?.libelle + " » tend à diminuer." : "Sens de l'effet non précisé."}</span>
    </div>
    <div class="dl-champ"><span class="dl-libelle">Statut de la relation</span>
      ${seg(STATUTS_LIENS.map((s) => [s, STATUTS[s].court, STATUTS[s].libelle]), l.statut, champ("statut"))}
      <span class="aide">Démontrée : étayée par des preuves solides (trait plein). Sinon : incertaine (tireté).</span>
    </div>
    <div class="deux">
      <${Selecteur} libelle="Type" valeur=${l.type} surChangement=${champ("type")} options=${Object.entries(TYPES_LIENS).map(([valeur, libelle]) => ({ valeur, libelle }))} />
      <${Selecteur} libelle="Intensité" valeur=${l.intensite} surChangement=${champ("intensite")} options=${INTENSITES} />
    </div>
    <div class="deux">
      <${ChampTexte} libelle="Délai" type="number" min="0" valeur=${l.delai?.valeur ?? ""} surChangement=${(v) => maj({ ...l, delai: v === "" || v === 0 && !l.delai ? null : { valeur: Number(v), unite: l.delai?.unite || "semaines" } })} />
      <${Selecteur} libelle="Unité du délai" valeur=${l.delai?.unite || "semaines"} surChangement=${(u) => maj({ ...l, delai: { valeur: l.delai?.valeur ?? 1, unite: u } })} options=${UNITES_DELAI} />
    </div>
    <${Selecteur} libelle="Niveau de confiance" valeur=${l.confiance || "faible"} surChangement=${champ("confiance")} options=${Object.keys(CONFIANCES).map((c) => ({ valeur: c, libelle: c }))} />
    <${ChampTexte} libelle="Hypothèse" multiligne lignes=${2} valeur=${l.hypothese || ""} surChangement=${champ("hypothese")} aide="L'affirmation testable que ce lien représente." />
    <${ChampTexte} libelle="Justification" multiligne lignes=${2} valeur=${l.justification || ""} surChangement=${champ("justification")} aide="Pourquoi y croire ? Observations, raisonnement, expérience." />
    <${ChampTexte} libelle="Source éventuelle" valeur=${l.source_ref || ""} surChangement=${(v) => maj({ ...l, source_ref: v || null })} aide="Seulement une source vérifiable (auteur, titre, année…)." />
    <${Note} type="causalite">Un lien dessiné n'est pas une preuve de causalité.</${Note}>
    <div class="section" style="display:flex;gap:8px;flex-wrap:wrap">
      <${Bouton} variante="secondaire" petit surClic=${inverser}>Inverser le sens</${Bouton}>
      <${Bouton} variante="discret" petit surClic=${supprimer}>Supprimer la relation</${Bouton}>
    </div>
  </div>`;
}

// ───────── Panneau : vue d'ensemble et analyse ─────────
function VueEnsemble({ carte, analyse, etatAnalyse, lancerAnalyse, boucleActive, choisirBoucle, nomNoeud }) {
  const nomLien = (ref) => { const l = carte.liens.find((x) => x.id === ref); return l ? `« ${nomNoeud(l.source)} → ${nomNoeud(l.cible)} »` : ref; };
  const incertains = carte.liens.filter((l) => l.statut !== "demontre").length;
  return html`<div>
    <div class="surtitre">Vue d'ensemble</div>
    <div class="carte-compte">
      <div><b>${carte.noeuds.length}</b><span>nœuds</span></div>
      <div><b>${carte.liens.length}</b><span>relations</span></div>
      <div><b>${incertains}</b><span>incertaines</span></div>
    </div>
    <p class="meta">Double-cliquez sur le fond pour créer un nœud ; glissez d'un nœud à un autre avec l'outil « relier » (ou Maj + glisser) ; double-cliquez sur un nœud pour l'explorer.</p>
    <div class="section">
      <h4>Analyse de structure</h4>
      <p class="meta">Repère les boucles de rétroaction, goulots, dépendances critiques et points de levier <em>possibles</em> à partir des liens que vous avez dessinés — pas à partir du monde réel.</p>
      <${Bouton} variante="secondaire" petit surClic=${lancerAnalyse} desactive=${etatAnalyse === "en-cours" || !carte.liens.length}>${etatAnalyse === "en-cours" ? "Analyse…" : analyse ? "Relancer l'analyse" : "Analyser la carte"}</${Bouton}>
      ${etatAnalyse === "indisponible" && html`<${Note} type="attention">L'analyse automatique n'est pas encore disponible (elle est fournie par l'atelier de modélisation).</${Note}>`}
      ${etatAnalyse && etatAnalyse.startsWith?.("erreur") && html`<${Note} type="attention">${etatAnalyse}</${Note}>`}
    </div>
    ${analyse && html`<div>
      <div class="section"><h4>Boucles de rétroaction (${analyse.boucles.length})</h4>
        ${analyse.boucles.length ? html`<ul class="carte-liste-analyse">${analyse.boucles.map((b) => html`<li>
          <button class="boucle" aria-pressed=${boucleActive?.id === b.id ? "true" : "false"} onClick=${() => choisirBoucle(boucleActive?.id === b.id ? null : b)}>
            <span class="lettre">${b.libelle}</span>
            <span><span class="chemin">${b.noeuds.map(nomNoeud).join(" → ")} → ${nomNoeud(b.noeuds[0])}</span>
              <span class="meta" style="display:block">${b.type === "R" ? "amplificatrice : un écart se renforce" : b.type === "B" ? "stabilisatrice : un écart se corrige" : "nature inconnue : une polarité manque"}${b.delai_total ? " · délai " + b.delai_total : ""}${b.delais_manquants ? " · " + (b.delais_manquants === 1 ? "1 délai non renseigné" : b.delais_manquants + " délais non renseignés") : ""}</span>
              ${b.fragile && html`<span class="meta" style="display:flex;gap:6px;align-items:center;margin-top:2px">lien le plus fragile : <${BadgeStatut} statut=${b.fragile} compact /></span>`}
              ${b.limites.length ? html`<span class="limites" style="display:block">${b.limites.join(" ")}</span>` : null}</span>
          </button></li>`)}</ul>` : html`<p class="meta">Aucune boucle fermée dans la carte.</p>`}
        ${analyse.limitesPar.boucles.length ? html`<details class="limites-meca"><summary>Limites de ce mécanisme</summary><ul>${analyse.limitesPar.boucles.map((x) => html`<li>${x}</li>`)}</ul></details>` : null}
      </div>
      ${[["Points de levier candidats", analyse.leviers, "leviers"], ["Goulots d'étranglement possibles", analyse.goulots, "goulots"], ["Dépendances critiques", analyse.dependances, "dependances"]].map(([titre, liste, cle]) => liste.length ? html`
        <div class="section"><h4>${titre}</h4><ul class="carte-liste-analyse">${liste.map((x) => html`<li><strong>${nomNoeud(x.noeud)}</strong>${x.raison || x.explication ? html` — <span>${x.raison || x.explication}</span>` : null}
          ${x.limites?.length ? html`<div class="limites">${x.limites.join(" ")}</div>` : null}</li>`)}</ul>
          ${analyse.limitesPar[cle].length ? html`<details class="limites-meca"><summary>Limites de ce mécanisme</summary><ul>${analyse.limitesPar[cle].map((x) => html`<li>${x}</li>`)}</ul></details>` : null}</div>` : null)}
      ${analyse.effets.length ? html`<div class="section"><h4>Effets indirects</h4><ul class="carte-liste-analyse">${analyse.effets.slice(0, 8).map((e) => html`<li>${e}</li>`)}</ul>
        ${analyse.limitesPar.effets.length ? html`<details class="limites-meca"><summary>Limites de ce mécanisme</summary><ul>${analyse.limitesPar.effets.map((x) => html`<li>${x}</li>`)}</ul></details>` : null}</div>` : null}
      ${analyse.maillon_faible ? html`<div class="section"><h4>Maillon faible</h4><p class="meta">Relation ${nomLien(analyse.maillon_faible.ref)} <${BadgeStatut} statut=${analyse.maillon_faible.statut} compact /> : aucune conclusion de cette analyse n'est plus solide qu'elle.</p></div>` : null}
      ${(analyse.limites.length || analyse.hypotheses.length) ? html`<div class="section"><h4>Hypothèses et limites de l'analyse</h4><ul class="carte-liste-analyse">${[...analyse.hypotheses, ...analyse.limites, ...analyse.avertissements].map((x) => html`<li class="meta">${x}</li>`)}</ul></div>` : null}
    </div>`}
  </div>`;
}

// ───────── Cartouche (légende permanente) ─────────
function Cartouche() {
  const [replie, setReplie] = useState(false);
  const trait = (dash, w, c = "var(--encre)") => html`<svg width="30" height="8"><line x1="0" y1="4" x2="30" y2="4" style=${`stroke:${c};stroke-width:${w};stroke-dasharray:${dash || "none"}`} /></svg>`;
  return html`<div class=${"carte-cartouche" + (replie ? " replie" : "")} aria-label="Légende de la carte">
    <button class="replier" title=${replie ? "Afficher la légende" : "Replier la légende"} onClick=${() => setReplie(!replie)}>${replie ? "+" : "−"}</button>
    <p class="rappel">Un lien dessiné n'est pas une preuve de causalité.</p>
    <div class="rangs">
      <span>${trait(null, 2.2)} démontrée</span><span>${trait("7 5", 1.6, "var(--encre-2)")} incertaine</span>
      <span><b style="color:var(--positif)">+</b> même sens</span><span><b style="color:var(--accent-2)">−</b> sens opposé</span>
      <span><svg width="16" height="12"><line x1="0" y1="6" x2="16" y2="6" style="stroke:var(--encre)"/><line x1="6" y1="1" x2="6" y2="11" style="stroke:var(--encre);stroke-width:1.5"/><line x1="10" y1="1" x2="10" y2="11" style="stroke:var(--encre);stroke-width:1.5"/></svg> délai</span>
    </div>
    <details><summary>Types de nœuds et statuts</summary>
      <div class="types-legende">${Object.entries(TYPES_NOEUDS).map(([t, lib]) => html`<span><svg width="30" height="16" viewBox="0 0 64 28" class="apercu">${FORMES_APERCU[t]}</svg>${lib}</span>`)}</div>
      <div class="rangs" style="margin-top:6px">${STATUTS_NOEUDS.map((s) => html`<span style=${`color:var(--st-${s})`}><${GlypheStatut} statut=${s} taille=${10} /><span style="color:var(--encre-2)">${STATUTS[s].court}</span></span>`)}</div>
    </details>
  </div>`;
}

// ───────── Éditeur ─────────
function Editeur({ id, requete, api, naviguer }) {
  const [questionDossier, setQuestionDossier] = useState(null);
  const [doc, setDoc] = useState(null);
  const [carte, setCarte] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [sel, setSel] = useState(null);
  const [mode, setMode] = useState("selection");
  const [typeNouveau, setTypeNouveau] = useState("variable");
  const [choixType, setChoixType] = useState(false);
  const [etat, setEtat] = useState("enregistre");
  const [analyse, setAnalyse] = useState(null);
  const [etatAnalyse, setEtatAnalyse] = useState(null);
  const [boucle, setBoucle] = useState(null);
  const [focus, setFocus] = useState(null);
  const [zoomInfo, setZoomInfo] = useState({ k: 1, niveau: 2 });
  const scene = useRef(null), vue = useRef(null), minuteur = useRef(null), carteRef = useRef(null), analyseRef = useRef(null);
  analyseRef.current = analyse;

  // Chargement
  useEffect(() => {
    api.get(`/api/documents/${GENRE}/${id}`).then((d) => { setDoc(d); const c = normaliser(d.contenu); setCarte(c); carteRef.current = c;
      if (c.dossier) api.get(`/api/dossiers/${encodeURIComponent(c.dossier)}`).then((x) => setQuestionDossier(x.contenu?.question || x.question || null), () => {}); }, (e) => setErreur(String(e.message || e)));
  }, [id]);

  const enregistrer = useCallback(async (c) => {
    setEtat("enregistrement");
    try { const d = await api.put(`/api/documents/${GENRE}/${id}`, c); setDoc(d); setEtat("enregistre"); }
    catch (e) { setEtat("erreur"); console.error(e); }
  }, [id]);
  const planifier = (c) => { setEtat("modifie"); clearTimeout(minuteur.current); minuteur.current = setTimeout(() => enregistrer(c), 1200); };

  // Montage du canevas (une fois la carte chargée)
  useEffect(() => {
    if (!carte || vue.current || !scene.current) return;
    vue.current = monterCarte(scene.current, carte, {
      surSelection: (s) => { setSel(s); setChoixType(false); },
      surChangement: (c) => { carteRef.current = c; setCarte(c); planifier(c); if (analyseRef.current) setEtatAnalyse("perimee"); },
      surFocus: setFocus,
      surBoucle: setBoucle,
    });
    const z = (e) => setZoomInfo(e.detail);
    scene.current.addEventListener("carte-zoom", z);
  }, [carte]);
  useEffect(() => () => { clearTimeout(minuteur.current); if (vue.current) vue.current.detruire(); vue.current = null; }, []);
  // Enregistrer avant de quitter la page si nécessaire
  useEffect(() => () => { if (minuteur.current && carteRef.current) { clearTimeout(minuteur.current); api.put(`/api/documents/${GENRE}/${id}`, carteRef.current).catch(() => {}); } }, [id]);

  // Raccourcis clavier des outils
  useEffect(() => {
    const f = (e) => {
      const t = e.target; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "v" || e.key === "V") choisirMode("selection");
      else if (e.key === "n" || e.key === "N") choisirMode("noeud");
      else if (e.key === "l" || e.key === "L") choisirMode("lien");
      else if (e.key === "f" || e.key === "F") vue.current && vue.current.ajuster();
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  });

  const choisirMode = (m, type) => { setMode(m); if (type) setTypeNouveau(type); vue.current && vue.current.mode(m, type || typeNouveau); };
  const majCarte = (c) => { carteRef.current = c; setCarte(c); vue.current && vue.current.maj(c); planifier(c); if (analyse) setEtatAnalyse("perimee"); };
  const majNoeud = (n) => majCarte({ ...carte, noeuds: carte.noeuds.map((m) => (m.id === n.id ? n : m)) });
  const majLien = (l) => majCarte({ ...carte, liens: carte.liens.map((m) => (m.id === l.id ? l : m)) });

  const lancerAnalyse = async () => {
    setEtatAnalyse("en-cours");
    try {
      const r = await api.post("/api/carte/analyse", carte);
      const a = adapterAnalyse(r, carte);
      setAnalyse(a); setEtatAnalyse(null); setBoucle(null);
      vue.current && vue.current.analyse(a);
    } catch (e) {
      const m = String(e.message || e);
      setEtatAnalyse(/ 404 | 405 /.test(m) ? "indisponible" : "erreur : " + m);
    }
  };
  const choisirBoucle = (b) => { setBoucle(b); vue.current && vue.current.surlignerBoucle(b); };
  const nomNoeud = (nid) => carte.noeuds.find((n) => n.id === nid)?.libelle || nid;

  const importer = async () => {
    try {
      const c = await lireFichierJson();
      if (!confirm("Remplacer le contenu de cette carte par le fichier importé ? La version actuelle reste dans l'historique.")) return;
      majCarte(normaliser({ ...c, dossier: carte.dossier ?? c.dossier ?? null }));
      vue.current && vue.current.ajuster();
    } catch (e) { alert("Import impossible : " + (e.message || e)); }
  };

  if (erreur) return html`<${Page}><${Note} type="attention" titre="Carte introuvable.">${erreur}</${Note}><${Bouton} href="#/carte" variante="secondaire">Retour aux cartes</${Bouton}></${Page}>`;
  if (!carte) return html`<div class="carte-editeur"><p class="meta" style="padding:24px">Chargement de la carte…</p></div>`;

  const objet = sel && (sel.genre === "noeud" ? carte.noeuds.find((n) => n.id === sel.id) : carte.liens.find((l) => l.id === sel.id));
  const libEtat = { enregistre: "enregistrée" + (doc ? " · révision " + doc.revision : ""), modifie: "modifications non enregistrées", enregistrement: "enregistrement…", erreur: "échec de l'enregistrement" }[etat];
  const focusNoeud = focus && carte.noeuds.find((n) => n.id === focus);

  return html`<div class="carte-editeur">
    <div class="carte-tete">
      <a class="retour" href=${carte.dossier ? "#/dossiers/" + encodeURIComponent(carte.dossier) : "#/carte"}>← ${carte.dossier ? "Retour au dossier" : "Cartes"}</a>
      <div class="carte-titres">
        ${carte.dossier && html`<span class="surtitre carte-dossier" title="Question du dossier">Dossier · ${questionDossier || "…"}</span>`}
        <input class="carte-titre" aria-label="Titre de la carte" value=${carte.titre} placeholder="Titre de la carte" onInput=${(e) => majCarte({ ...carte, titre: e.currentTarget.value })} />
      </div>
      ${focusNoeud && html`<span class="carte-fil"><button onClick=${() => vue.current.focaliser(null)}>Vue globale</button> › <strong>${focusNoeud.libelle}</strong></span>`}
      ${carte.fictif && html`<span class="meta">fictif</span>`}
      <span class=${"carte-etat" + (etat !== "enregistre" ? " sale" : "")} role="status">${libEtat}</span>
      <div class="carte-tete-actions">
        <${Bouton} variante="discret" petit surClic=${importer} titre="Remplacer par un fichier JSON">Importer</${Bouton}>
        <${Bouton} variante="discret" petit surClic=${() => telecharger(nomFichier(carte.titre), carte)} titre="Télécharger la carte en JSON">Exporter</${Bouton}>
      </div>
    </div>

    <div class="carte-palette" role="toolbar" aria-label="Outils de la carte" style="position:relative">
      <button class="carte-outil" aria-pressed=${mode === "selection" ? "true" : "false"} title="Sélectionner et déplacer (V)" onClick=${() => choisirMode("selection")}>${ICONES.selection}<span class="raccourci">V</span></button>
      <button class="carte-outil" aria-pressed=${mode === "noeud" ? "true" : "false"} title=${"Ajouter un nœud : " + TYPES_NOEUDS[typeNouveau] + " (N)"} onClick=${() => { choisirMode("noeud"); setChoixType(!choixType); }}>${ICONES.noeud}<span class="raccourci">N</span></button>
      <button class="carte-outil" aria-pressed=${mode === "lien" ? "true" : "false"} title="Relier deux nœuds : glisser de l'un à l'autre (L)" onClick=${() => choisirMode("lien")}>${ICONES.lien}<span class="raccourci">L</span></button>
      <hr />
      <button class="carte-outil" title="Ajuster la vue (F)" onClick=${() => vue.current.ajuster()}>${ICONES.ajuster}<span class="raccourci">F</span></button>
      <button class="carte-outil" title="Supprimer la sélection (Suppr)" disabled=${!sel} style=${sel ? "" : "opacity:.35"} onClick=${() => vue.current.supprimerSelection()}>${ICONES.supprimer}</button>
      ${choixType && html`<div class="carte-types" role="menu" aria-label="Type du nouveau nœud">${Object.entries(TYPES_NOEUDS).map(([t, lib]) => html`
        <button type="button" role="menuitemradio" aria-pressed=${typeNouveau === t ? "true" : "false"} onClick=${() => { choisirMode("noeud", t); setChoixType(false); }}>
          <svg viewBox="0 0 64 28">${FORMES_APERCU[t]}</svg>${lib}</button>`)}</div>`}
    </div>

    <div class="carte-scene">
      <div ref=${scene} style="position:absolute;inset:0"></div>
      ${!carte.noeuds.length && html`<div class="carte-aide-vide"><div>
        <div class="surtitre">Carte vierge</div><h2>Par quoi commence le système ?</h2>
        <p class="meta">Choisissez l'outil « ajouter un nœud » (N) puis cliquez sur le papier, ou double-cliquez n'importe où. Commencez par ce que vous cherchez à comprendre, puis ce qui l'influence.</p>
      </div></div>`}
      <${Cartouche} />
      ${carte.guide && carte.noeuds.length > 0 && html`<${PremiersPas} carte=${carte} fermer=${() => majCarte({ ...carte, guide: false })} />`}
      <div class="carte-echelle">
        <span class="niveau">${["", "vue globale", "composants", "détail"][zoomInfo.niveau]}<br />${Math.round(zoomInfo.k * 100)} %</span>
        <button title="Dézoomer" onClick=${() => vue.current.zoomer(1 / 1.4)}>−</button>
        <button title="Zoomer" onClick=${() => vue.current.zoomer(1.4)}>+</button>
      </div>
    </div>

    <aside class="carte-panneau" aria-label="Propriétés">
      ${objet && sel.genre === "noeud" && html`<${ProprietesNoeud} key=${objet.id} n=${objet} nouveau=${!!sel.nouveau} maj=${majNoeud} analyse=${analyse}
          supprimer=${() => vue.current.supprimerSelection()} focaliser=${(nid) => vue.current.focaliser(nid)} />`}
      ${objet && sel.genre === "lien" && html`<${ProprietesLien} key=${objet.id} l=${objet} carte=${carte} maj=${majLien}
          supprimer=${() => vue.current.supprimerSelection()} inverser=${() => majLien({ ...objet, source: objet.cible, cible: objet.source })} />`}
      ${!objet && html`<${VueEnsemble} carte=${carte} analyse=${analyse} etatAnalyse=${etatAnalyse} lancerAnalyse=${lancerAnalyse}
          boucleActive=${boucle} choisirBoucle=${choisirBoucle} nomNoeud=${nomNoeud} />`}
      ${!objet && etatAnalyse === "perimee" && html`<${Note} type="attention">La carte a changé depuis l'analyse : relancez-la.</${Note}>`}
    </aside>
  </div>`;
}

// ───────── Premiers pas (carte neuve) ─────────
// Une carte neuve n'est pas une toile blanche : un objectif est déjà posé, et trois invites
// guident les premiers gestes. Chaque invite se coche d'elle-même ; le guide disparaît ensuite.
const LIBELLE_OBJECTIF = "Ce que je cherche à comprendre";
const carteNeuve = (question) => ({
  titre: "", liens: [], guide: true,
  noeuds: [{ id: "n1", type: "objectif", libelle: question || LIBELLE_OBJECTIF, description: "", statut: "hypothese", confiance: "moyenne", x: 0, y: 0 }],
});

function PremiersPas({ carte, fermer }) {
  const objectif = carte.noeuds.find((n) => n.type === "objectif");
  const etapes = [
    { fait: !!objectif && objectif.libelle !== LIBELLE_OBJECTIF,
      titre: "Nommer ce que vous cherchez à comprendre",
      aide: "Cliquez sur l'objectif, puis écrivez-le dans le panneau de droite : « mes heures de projet à 12 mois », « la qualité de service »…" },
    { fait: carte.noeuds.length >= 3,
      titre: "Ajouter deux choses qui l'influencent",
      aide: "Double-cliquez sur le papier (ou outil N). Pensez ressources, contraintes, acteurs, habitudes." },
    { fait: carte.liens.length >= 1,
      titre: "Relier et qualifier une relation",
      aide: "Outil L, ou Maj + glisser d'un nœud à l'autre. Dites ensuite si l'effet est + ou −, et si la relation est démontrée ou supposée." },
  ];
  const courante = etapes.findIndex((e) => !e.fait);
  return html`<section class="carte-guide" aria-label="Premiers pas">
    <button class="replier" type="button" title="Masquer le guide" onClick=${fermer}>×</button>
    <div class="surtitre">Premiers pas</div>
    <ol>${etapes.map((e, i) => html`<li class=${e.fait ? "fait" : i === courante ? "courante" : ""}>
      <span class="case" aria-hidden="true">${e.fait ? "✓" : i + 1}</span>
      <div><strong>${e.titre}</strong>${i === courante && html`<p>${e.aide}</p>`}</div></li>`)}</ol>
    ${courante === -1 && html`<p class="bravo">Le squelette est posé. Continuez, puis lancez l'analyse : elle dira ce qu'elle voit, et ce qu'elle ne peut pas savoir.</p>`}
  </section>`;
}

// ───────── Liste des cartes ─────────
function Liste({ api, naviguer, requete }) {
  const [cartes, setCartes] = useState(null);
  const [erreur, setErreur] = useState(null);
  const dossier = requete.get("dossier");
  const [dos, setDos] = useState(null);
  useEffect(() => { api.get(`/api/documents/${GENRE}`).then(setCartes, (e) => setErreur(String(e))); }, []);
  useEffect(() => { if (dossier) api.get(`/api/dossiers/${encodeURIComponent(dossier)}`).then(setDos, () => {}); }, [dossier]);
  const question = dos ? (dos.contenu?.question || dos.question) : null;
  const objectifDossier = dos ? (dos.contenu?.objectif || dos.objectif || null) : null;
  const creer = async (contenu) => {
    try {
      const c = normaliser({ ...contenu, dossier: dossier || contenu.dossier || null });
      const d = await api.post(`/api/documents/${GENRE}`, c);
      if (dossier) { try { await api.post(`/api/dossiers/${dossier}/liens`, { genre: GENRE, id: d.id }); } catch (e) { console.warn(e); } }
      naviguer(`carte/${d.id}`);
    } catch (e) { setErreur(String(e.message || e)); }
  };
  const exemple = async () => creer(await (await fetch("/web/modules/carte/exemple-fictif.json")).json());
  const importer = async () => { try { creer(await lireFichierJson()); } catch (e) { setErreur("Import impossible : " + (e.message || e)); } };
  return html`<${Page}>
    <${EnTete} surtitre="Atelier · System Mapper" titre="Cartographier un système"
      chapeau="Dessinez les composants, acteurs, ressources et contraintes d'une situation, puis les relations que vous supposez entre eux. La carte rend visibles les boucles, les délais et les points de levier possibles."
      actions=${html`${dossier ? html`<${Bouton} variante="discret" href=${"#/dossiers/" + encodeURIComponent(dossier)}>← Retour au dossier</${Bouton}>` : null}
        <${Bouton} surClic=${() => creer({ ...carteNeuve(objectifDossier || question), titre: dossier ? "Carte du système" : "" })}>${dossier ? "Nouvelle carte pour ce dossier" : "Nouvelle carte"}</${Bouton}>
        <${Bouton} variante="secondaire" surClic=${exemple}>Ouvrir l'exemple fictif</${Bouton}>
        <${Bouton} variante="discret" surClic=${importer}>Importer un JSON</${Bouton}>`} />
    ${dossier && html`<${Note} titre="Rattachement.">La carte créée sera rattachée au dossier ${question ? html`« ${question} »` : "en cours"} ; son objectif (ou, à défaut, sa question) est posé au centre de la carte.</${Note}>`}
    ${erreur && html`<${Note} type="attention">${erreur}</${Note}>`}
    <${Note} type="causalite" titre="Un lien dessiné n'est pas une preuve de causalité.">La carte représente vos hypothèses sur un système ; chaque relation porte son statut, sa confiance et sa justification.</${Note}>
    ${cartes === null ? html`<p class="meta">Chargement…</p>` : cartes.length ? html`<ul class="carte-liste">${cartes.map((d) => html`<li><a href=${"#/carte/" + d.id}>
        <span><span class="t">${d.contenu.titre || "Carte sans titre"}</span><br /><span class="meta">${(d.contenu.noeuds || []).length} nœuds · ${(d.contenu.liens || []).length} relations${d.contenu.fictif ? " · fictif" : ""}</span></span>
        <span class="meta">${new Date(d.modifie).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })} · révision ${d.revision}</span></a></li>`)}</ul>`
      : html`<p class="prose">Aucune carte pour l'instant. Commencez par une carte vierge, ou ouvrez l'exemple fictif : le temps d'Inès Marchal entre apprentissage et projets.</p>`}
  </${Page}>`;
}

// ───────── Montage du module ─────────
export function monter(racine, ctx) {
  if (!document.querySelector("link[data-carte-css]")) {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/web/modules/carte/carte.css"; l.dataset.carteCss = ""; document.head.appendChild(l);
  }
  const [id] = ctx.route.segments;
  render(id
    ? html`<${Editeur} id=${id} requete=${ctx.route.requete} api=${ctx.api} naviguer=${ctx.naviguer} />`
    : html`<${Liste} api=${ctx.api} naviguer=${ctx.naviguer} requete=${ctx.route.requete} />`, racine);
  return () => { render(null, racine); };
}
