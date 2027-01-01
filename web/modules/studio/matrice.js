// Matrice de décision réutilisable (contrat CONTRATS §7) :
//   monterMatrice(el, decision, {lectureSeule, surChangement}) → {maj(decision), detruire()}
// Options dans l'ordre de saisie ; aucune mise en avant d'une option.
// Une contrainte éliminatoire se distingue visuellement d'un poids (préférence).
import { render } from "preact";
import { html, BadgeStatut } from "@ui/composants.js";
import { formatNombre } from "@ui/graphiques.js";

const NATURES = { quantitatif: "quantitatif", ordinal: "ordinal", qualitatif: "qualitatif" };
const OPS = { ">=": "≥", ">": ">", "<=": "≤", "<": "<", "==": "=" };

export function chargerStyleStudio() {
  if (!document.querySelector("link[data-studio]")) {
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = "/web/modules/studio/studio.css"; l.dataset.studio = "1";
    document.head.appendChild(l);
  }
}

function niveau(c, v) {
  if (v === null || v === undefined || v === "") return null;
  if (c.nature === "ordinal" && c.echelle && typeof v === "string") { const k = c.echelle.indexOf(v); return k < 0 ? null : k; }
  if (c.nature === "qualitatif") return null;
  const x = Number(v); return Number.isFinite(x) ? x : null;
}

export function respecte(c, v) {
  if (!c.contrainte || c.contrainte.seuil === undefined || c.contrainte.seuil === null) return true;
  const a = niveau(c, v), b = niveau(c, c.contrainte.seuil);
  if (a === null || b === null) return true;
  switch (c.contrainte.operateur || ">=") {
    case ">=": return a >= b; case ">": return a > b; case "<=": return a <= b; case "<": return a < b; case "==": return a === b;
  }
  return true;
}

export function texteContrainte(c) {
  if (!c.contrainte) return "";
  return `${OPS[c.contrainte.operateur || ">="] || c.contrainte.operateur} ${c.contrainte.seuil}`;
}

/** Affichage sans fausse précision (précision adaptée à l'ordre de grandeur, virgule française). */
function fmt(v) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "number") return formatNombre(v);
  return String(v);
}

/** Évaluations : 2 chiffres significatifs, même format pour la valeur et l'intervalle (« 48 [44 ; 57] »). */
function fmtEval(v) {
  if (typeof v !== "number" || !Number.isFinite(v)) return fmt(v);
  return Number(v.toPrecision(2)).toLocaleString("fr-FR", { maximumFractionDigits: 6 });
}

/** Lecture d'un nombre saisi à la française (« 1,3 », « 1 250 ») ; null si vide, NaN si illisible. */
function lireNombre(t) {
  const s = String(t).replace(/[\s\u202f\u00a0]/g, "").replace(",", ".");
  return s === "" ? null : Number(s);
}

function Cellule({ c, e, lectureSeule, changer }) {
  const v = e ? e.valeur : null;
  const ok = respecte(c, v);
  const statut = e && e.statut;
  let champ;
  if (lectureSeule) {
    champ = html`<span class="studio-m-valeur chiffre">${fmtEval(v)}</span>`;
  } else if (c.nature === "ordinal" && c.echelle) {
    champ = html`<select class="studio-m-champ" aria-label=${c.libelle} value=${v ?? ""} onChange=${(ev) => changer({ valeur: ev.target.value || null })}>
      <option value="">—</option>${c.echelle.map((n) => html`<option value=${n}>${n}</option>`)}</select>`;
  } else if (c.nature === "qualitatif") {
    champ = html`<textarea class="studio-m-champ studio-m-texte" rows="2" aria-label=${c.libelle} value=${v ?? ""}
      onChange=${(ev) => changer({ valeur: ev.target.value })}></textarea>`;
  } else {
    // Affiché à 2 chiffres significatifs, comme l'intervalle ; la valeur exacte est conservée tant qu'on ne la modifie pas, et apparaît au survol.
    const exact = typeof v === "number" ? v.toLocaleString("fr-FR", { maximumFractionDigits: 6, useGrouping: false }) : v ?? "";
    champ = html`<input class="studio-m-champ chiffre" type="text" inputmode="decimal" aria-label=${c.libelle}
      title=${typeof v === "number" ? "Valeur exacte : " + exact : null}
      value=${typeof v === "number" ? fmtEval(v) : v ?? ""}
      onChange=${(ev) => { const n = lireNombre(ev.target.value); if (n === null || Number.isFinite(n)) changer({ valeur: n }); else ev.target.value = typeof v === "number" ? fmtEval(v) : ""; }} />`;
  }
  const intervalle = e && (e.min !== undefined && e.min !== null) && (e.max !== undefined && e.max !== null)
    ? html`<span class="studio-m-intervalle chiffre" title="Intervalle d'incertitude">[${fmtEval(e.min)} ; ${fmtEval(e.max)}]</span>` : null;
  return html`<td class=${"studio-m-cellule" + (ok ? "" : " studio-m-viole") + " studio-m-nature-" + c.nature}>
    ${champ}
    ${intervalle}
    <span class="studio-m-meta">
      ${statut ? html`<${BadgeStatut} statut=${statut} compact />` : null}
      ${ok ? null : html`<span class="studio-m-hors" title="Cette valeur ne respecte pas la contrainte éliminatoire">hors contrainte</span>`}
    </span>
  </td>`;
}

function Matrice({ decision, lectureSeule, surChangement }) {
  const options = decision.options || [];
  const criteres = decision.criteres || [];
  const evals = decision.evaluations || {};
  const numerique = (c) => c.nature === "quantitatif" || (c.nature === "ordinal" && c.conversion_numerique);
  const sommePoids = criteres.reduce((s, c) => s + (numerique(c) ? Number(c.poids) || 0 : 0), 0);
  const part = (c) => (numerique(c) && sommePoids > 0 ? Math.round(100 * (Number(c.poids) || 0) / sommePoids) + " %" : "");

  const copie = () => JSON.parse(JSON.stringify(decision));
  const changerEval = (oid, cid, patch) => {
    const d = copie();
    d.evaluations = d.evaluations || {};
    d.evaluations[oid] = d.evaluations[oid] || {};
    d.evaluations[oid][cid] = { ...(d.evaluations[oid][cid] || {}), ...patch };
    surChangement && surChangement(d);
  };
  const changerPoids = (cid, p) => {
    const d = copie();
    const c = d.criteres.find((x) => x.id === cid); c.poids = p;
    surChangement && surChangement(d);
  };

  return html`<div class="studio-matrice-cadre">
    <table class="studio-matrice">
      <caption class="studio-m-legende">
        Options dans l'ordre de saisie. <span class="studio-m-pastille-contrainte">⊘ contrainte</span> = limite éliminatoire ;
        le <strong>poids</strong> est une préférence. Les critères qualitatifs ne sont jamais convertis en nombre.
      </caption>
      <thead><tr>
        <th scope="col" class="studio-m-coin">Option</th>
        ${criteres.map((c) => html`<th scope="col" class=${"studio-m-critere studio-m-nature-" + c.nature}>
          <div class="studio-m-critere-nom">${c.libelle}</div>
          <div class="studio-m-critere-info">
            <span title=${c.sens === "min" ? "Plus c'est bas, mieux c'est" : "Plus c'est haut, mieux c'est"}>${c.nature === "qualitatif" ? "" : c.sens === "min" ? "↓ mieux" : "↑ mieux"}</span>
            <span class="studio-m-nature">${NATURES[c.nature] || c.nature}</span>
            ${c.unite ? html`<span class="studio-m-unite">${c.unite}</span>` : null}
          </div>
          ${c.contrainte ? html`<div class="studio-m-pastille-contrainte" title=${c.contrainte.justification || "Contrainte éliminatoire"}>⊘ ${texteContrainte(c)}</div>` : null}
          ${c.nature === "qualitatif" ? html`<div class="studio-m-poids studio-m-sans-poids">à discuter, sans poids</div>`
            : lectureSeule ? html`<div class="studio-m-poids">poids ${fmt(Number(c.poids) || 0)} <span class="studio-m-part chiffre">${part(c)}</span></div>`
            : html`<label class="studio-m-poids">poids <input class="chiffre" type="number" min="0" step="0.05" value=${c.poids ?? 0}
                onChange=${(ev) => changerPoids(c.id, Math.max(0, Number(ev.target.value) || 0))} />
                <span class="studio-m-part chiffre">${part(c)}</span></label>`}
          ${c.nature === "ordinal" && !c.conversion_numerique ? html`<div class="studio-m-note">ordre seul : hors somme pondérée ; son poids compte dans le surclassement et l'ordre lexicographique</div>` : null}
        </th>`)}
      </tr></thead>
      <tbody>
        ${options.map((o) => html`<tr>
          <th scope="row" class="studio-m-option">
            <div class="studio-m-option-nom">${o.libelle || o.id}</div>
            ${o.reversible === false ? html`<div class="studio-m-irreversible">difficilement réversible</div>` : null}
          </th>
          ${criteres.map((c) => html`<${Cellule} c=${c} e=${(evals[o.id] || {})[c.id]} lectureSeule=${lectureSeule}
              changer=${(patch) => changerEval(o.id, c.id, patch)} />`)}
        </tr>`)}
      </tbody>
    </table>
  </div>`;
}

export function monterMatrice(el, decision, { lectureSeule = false, surChangement = null } = {}) {
  chargerStyleStudio();
  const dessiner = (d) => render(html`<${Matrice} decision=${d} lectureSeule=${lectureSeule} surChangement=${surChangement} />`, el);
  dessiner(decision);
  return { maj: dessiner, detruire: () => render(null, el) };
}

export { Matrice };
