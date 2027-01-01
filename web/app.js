// Coquille de l'application : barre de navigation, routeur par fragment (#/module/...),
// chargement paresseux des modules déclarés par /api/systeme/modules (manifestes).
// Contrat des modules : docs/contrats/CONTRATS.md §7. Propriété : direction artistique.
import { render } from "preact";
import { useState, useEffect } from "preact/hooks";
import { api } from "@ui/api.js";
import { html, themeActuel, appliquerTheme } from "@ui/composants.js";

const racineApp = document.getElementById("app");
const racineBarre = document.getElementById("barre");
let demonter = null;
let modules = [];
let jeton = 0;

function lireRoute() {
  const brut = location.hash.replace(/^#\/?/, "");
  const [chemin, requete = ""] = brut.split("?");
  const segments = chemin.split("/").filter(Boolean).map(decodeURIComponent);
  return { module: segments[0] || "accueil", segments: segments.slice(1), requete: new URLSearchParams(requete) };
}

export function naviguer(chemin) {
  location.hash = "#/" + chemin.replace(/^\/+/, "");
}

// ───────── Barre de navigation ─────────
const FAMILLES = [
  { id: "atelier", libelle: "Ateliers", vide: "Les ateliers arrivent." },
  { id: "experience", libelle: "Expériences", vide: "Les expériences arrivent." },
  { id: "bibliotheque", libelle: "Bibliothèque", lienExterne: { href: "/bibliotheque/", titre: "Bibliothèque HTML", sous_titre: "Chapitres, concepts, références vérifiables" } },
];

// Modules qui ont leur propre entrée dans la barre : jamais deux états actifs à la fois.
const ENTREES_DEDIEES = new Set(["dossiers", "design"]);

function Menu({ famille, actif, ouvert, basculer, fermer }) {
  const liste = modules.filter((m) => m.famille === famille.id && !ENTREES_DEDIEES.has(m.id));
  const courant = liste.some((m) => m.id === actif);
  return html`<div class="dl-nav-groupe" onMouseLeave=${fermer}>
    <button type="button" class="dl-nav-lien" aria-expanded=${ouvert ? "true" : "false"} aria-current=${courant ? "true" : "false"}
      onClick=${basculer}>${famille.libelle}<span class="chevron" aria-hidden="true">▾</span></button>
    ${ouvert && html`<div class="dl-menu" role="menu" onClick=${fermer}>
      ${liste.map((m) => html`<a role="menuitem" href=${"#/" + m.id}>${m.titre}${m.sous_titre && html`<span class="meta">${m.sous_titre}</span>`}</a>`)}
      ${famille.lienExterne && html`<a role="menuitem" href=${famille.lienExterne.href} target="_blank" rel="noopener">${famille.lienExterne.titre} ↗<span class="meta">${famille.lienExterne.sous_titre}</span></a>`}
      ${!liste.length && !famille.lienExterne && html`<div class="dl-menu-vide">${famille.vide}</div>`}
    </div>`}
  </div>`;
}

function Barre() {
  const [actif, setActif] = useState(lireRoute().module);
  const [ouvert, setOuvert] = useState(null);
  const [theme, setTheme] = useState(themeActuel());
  useEffect(() => {
    const maj = () => { setActif(lireRoute().module); setOuvert(null); };
    const echap = (e) => { if (e.key === "Escape") setOuvert(null); };
    window.addEventListener("hashchange", maj);
    window.addEventListener("keydown", echap);
    return () => { window.removeEventListener("hashchange", maj); window.removeEventListener("keydown", echap); };
  }, []);
  const dossiers = modules.find((m) => m.id === "dossiers");
  return html`<nav class="dl-barre" aria-label="Navigation principale">
    <a class="dl-marque" href="#/accueil">Decision <b>Lab</b></a>
    <div class="dl-nav">
      ${FAMILLES.map((f) => html`<${Menu} famille=${f} actif=${actif} ouvert=${ouvert === f.id}
          basculer=${() => setOuvert(ouvert === f.id ? null : f.id)} fermer=${() => setOuvert(null)} />`)}
      <div class="dl-nav-groupe"><a class="dl-nav-lien" href=${dossiers ? "#/dossiers" : "#/accueil"} aria-current=${actif === "dossiers" ? "true" : "false"}>Dossiers</a></div>
    </div>
    <div class="dl-barre-droite">
      <a class="dl-nav-lien" href="#/design" aria-current=${actif === "design" ? "true" : "false"} title="Design system">Design</a>
      <button type="button" class="dl-bouton dl-bouton--discret dl-bouton--petit" title="Basculer le thème clair / sombre"
        onClick=${() => { const t = theme === "sombre" ? "clair" : "sombre"; appliquerTheme(t); setTheme(t); }}>
        ${theme === "sombre" ? "Thème clair" : "Thème sombre"}</button>
    </div>
  </nav>`;
}

// ───────── Routeur ─────────
async function afficher() {
  const route = lireRoute();
  const mon = ++jeton;
  if (demonter) { try { demonter(); } catch (e) { console.error(e); } demonter = null; }
  racineApp.innerHTML = "";
  const m = modules.find((x) => x.id === route.module) || modules.find((x) => x.id === "accueil");
  if (!m) { racineApp.textContent = "Aucun module « accueil » déclaré."; return; }
  document.body.dataset.module = m.id;
  document.title = m.id === "accueil" ? "Decision Lab" : `${m.titre} · Decision Lab`;
  const vue = document.createElement("div");
  vue.className = "dl-vue";
  vue.id = "contenu";
  racineApp.appendChild(vue);
  try {
    const code = await import(`/web/modules/${m.id}/${m.entree || "module.js"}`);
    if (mon !== jeton) return; // une autre navigation a eu lieu entre-temps
    const r = await code.monter(vue, { route, naviguer, api, modules });
    if (mon !== jeton) { if (typeof r === "function") r(); return; }
    demonter = typeof r === "function" ? r : null;
  } catch (e) {
    console.error(e);
    vue.innerHTML = "";
    const pre = document.createElement("pre");
    pre.className = "erreur-module";
    pre.textContent = `Le module « ${m.id} » n'a pas pu s'afficher.\n${String(e)}`;
    vue.appendChild(pre);
  }
  window.scrollTo(0, 0);
}

async function demarrer() {
  modules = await api.get("/api/systeme/modules");
  render(html`<${Barre} />`, racineBarre);
  window.addEventListener("hashchange", afficher);
  await afficher();
}

demarrer();
