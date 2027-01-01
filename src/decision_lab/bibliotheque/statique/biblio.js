/* Bibliothèque Decision Lab — comportements de lecture.
   Script classique (pas de module) : fonctionne aussi en file://. */
(function () {
  "use strict";
  var doc = document.documentElement;
  var prefixe = document.body.dataset.prefixe || "";
  var PORT_APP = 8420;

  /* ---------------------------------------------------------- niveau de lecture */
  function appliquerNiveau(n) {
    doc.dataset.niveau = n;
    try { localStorage.setItem("dl-niveau", n); } catch (x) { /* navigation privée */ }
    document.querySelectorAll(".selecteur-niveau button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.choix === n));
    });
    var page = document.querySelector("article.page");
    var avis = document.querySelector(".avis-niveau");
    if (page && avis) {
      var dispo = (page.dataset.niveaux || "").split(" ").filter(Boolean);
      var masque = n !== "tous" && dispo.some(function (d) { return d !== n; });
      avis.hidden = !masque;
      if (masque && dispo.indexOf(n) < 0) {
        avis.firstChild.textContent = "Cette page n’a pas de section « " + n + " » : seules les parties communes sont affichées. ";
      }
    }
  }
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-choix]");
    if (b) { ev.preventDefault(); appliquerNiveau(b.dataset.choix); }
  });
  appliquerNiveau(doc.dataset.niveau || "tous");

  /* ---------------------------------------------------------- liens vers le laboratoire */
  if (location.protocol === "file:") {
    document.querySelectorAll("a.lien-app[data-app]").forEach(function (a) {
      a.href = "http://127.0.0.1:" + PORT_APP + "/" + a.dataset.app;
      a.title = "Nécessite le laboratoire démarré (./dl start)";
    });
  }

  /* ---------------------------------------------------------- notes en marge */
  var refs = document.querySelectorAll(".prose .footnote-ref a");
  if (refs.length && document.body.classList.contains("page-lecture")) {
    refs.forEach(function (a, i) {
      var note = document.querySelector(a.getAttribute("href"));
      if (!note) return;
      var bloc = a.closest("p, li, td, blockquote") || a.parentNode;
      var aside = document.createElement("aside");
      aside.className = "note-marge";
      var clone = note.cloneNode(true);
      clone.querySelectorAll(".footnote-backref").forEach(function (x) { x.remove(); });
      aside.innerHTML = '<span class="note-num">' + (i + 1) + "</span> " + clone.innerHTML;
      bloc.parentNode.insertBefore(aside, bloc);
    });
    document.body.classList.add("notes-en-marge");
  }

  /* ---------------------------------------------------------- bulles du glossaire */
  var bulle = null;
  document.addEventListener("mouseover", function (ev) {
    var a = ev.target.closest && ev.target.closest("a.terme[data-def]");
    if (!a || !a.dataset.def) return;
    bulle = bulle || document.body.appendChild(document.createElement("div"));
    bulle.className = "bulle";
    bulle.textContent = a.dataset.def;
    bulle.hidden = false;
    var r = a.getBoundingClientRect();
    bulle.style.left = Math.max(8, Math.min(window.innerWidth - 360, r.left + window.scrollX)) + "px";
    bulle.style.top = (r.bottom + window.scrollY + 6) + "px";
  });
  document.addEventListener("mouseout", function (ev) {
    if (bulle && ev.target.closest && ev.target.closest("a.terme")) bulle.hidden = true;
  });

  /* ---------------------------------------------------------- filtre du glossaire */
  var filtre = document.getElementById("filtre-glossaire");
  if (filtre) {
    filtre.addEventListener("input", function () {
      var q = normaliser(filtre.value);
      document.querySelectorAll(".entree").forEach(function (el) {
        el.hidden = q && el.dataset.terme.indexOf(q) < 0 && normaliser(el.textContent).indexOf(q) < 0;
      });
      document.querySelectorAll("h2.lettre").forEach(function (h) {
        var dl = h.nextElementSibling;
        h.hidden = dl && !dl.querySelector(".entree:not([hidden])");
      });
    });
  }

  /* ---------------------------------------------------------- sommaire actif */
  var liensToc = document.querySelectorAll(".toc a");
  if (liensToc.length && "IntersectionObserver" in window) {
    var parId = {};
    liensToc.forEach(function (a) { parId[decodeURIComponent(a.hash.slice(1))] = a; });
    var obs = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (en) {
        if (en.isIntersecting) {
          liensToc.forEach(function (a) { a.classList.remove("visible"); });
          var a = parId[en.target.id];
          if (a) a.classList.add("visible");
        }
      });
    }, { rootMargin: "0px 0px -70% 0px" });
    Object.keys(parId).forEach(function (id) { var h = document.getElementById(id); if (h) obs.observe(h); });
  }

  /* ---------------------------------------------------------- recherche plein texte */
  function normaliser(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’']/g, "'");
  }
  function echapper(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  var champ = document.getElementById("recherche");
  var zone = document.getElementById("resultats");
  var index = null, chargement = false, actif = -1;

  function charger(suite) {
    if (index) return suite();
    if (chargement) return;
    chargement = true;
    var s = document.createElement("script");
    s.src = prefixe + "recherche.js";
    s.onload = function () {
      index = (window.INDEX_RECHERCHE || []).map(function (e) {
        return { e: e, t: normaliser(e.t), s: normaliser(e.s), x: normaliser(e.x) };
      });
      suite();
    };
    document.head.appendChild(s);
  }
  function extrait(texte, mots) {
    var n = normaliser(texte), pos = -1;
    for (var i = 0; i < mots.length && pos < 0; i++) pos = n.indexOf(mots[i]);
    var debut = Math.max(0, pos - 60);
    var bout = texte.slice(debut, debut + 180);
    // Surlignage mot à mot : comparaison sans accents, affichage du texte d'origine.
    var h = bout.split(/(\s+)/).map(function (mot) {
      var nm = normaliser(mot);
      var touche = mots.some(function (m) { return m.length > 1 && nm.indexOf(m) >= 0; });
      return touche ? "<mark>" + echapper(mot) + "</mark>" : echapper(mot);
    }).join("");
    return (debut > 0 ? "… " : "") + h + (debut + 180 < texte.length ? " …" : "");
  }
  function chercher() {
    var q = normaliser(champ.value).trim();
    if (q.length < 2) { zone.hidden = true; return; }
    var mots = q.split(/\s+/).filter(Boolean);
    var res = [];
    index.forEach(function (it) {
      var score = 0;
      for (var i = 0; i < mots.length; i++) {
        var m = mots[i], s = 0;
        if (it.t.indexOf(m) >= 0) s += 10;
        if (it.s.indexOf(m) >= 0) s += 6;
        if (it.x.indexOf(m) >= 0) s += 1 + Math.min(3, it.x.split(m).length - 2);
        if (!s) return;
        score += s;
      }
      if (it.t === q || it.s === q) score += 20;
      res.push({ it: it, score: score });
    });
    res.sort(function (a, b) { return b.score - a.score; });
    res = res.slice(0, 12);
    actif = -1;
    zone.innerHTML = res.length ? res.map(function (r) {
      var e = r.it.e;
      return '<a href="' + prefixe + e.u + '"><span class="r-c">' + echapper(e.c) + "</span>" +
        '<span class="r-t">' + echapper(e.t) + (e.s ? " — " + echapper(e.s) : "") + "</span>" +
        '<span class="r-x">' + extrait(e.x, mots) + "</span></a>";
    }).join("") : '<div class="r-vide">Aucun résultat pour « ' + echapper(champ.value) + " ».</div>";
    zone.hidden = false;
  }
  if (champ) {
    champ.addEventListener("focus", function () { charger(function () {}); });
    champ.addEventListener("input", function () { charger(chercher); });
    champ.addEventListener("keydown", function (ev) {
      var liens = zone.querySelectorAll("a");
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        actif = (actif + (ev.key === "ArrowDown" ? 1 : -1) + liens.length) % liens.length;
        liens.forEach(function (a, i) { a.classList.toggle("actif", i === actif); });
      } else if (ev.key === "Enter" && liens.length) {
        location.href = liens[Math.max(0, actif)].href;
      } else if (ev.key === "Escape") {
        zone.hidden = true; champ.blur();
      }
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
        ev.preventDefault(); champ.focus();
      }
    });
    document.addEventListener("click", function (ev) {
      if (!ev.target.closest(".recherche")) zone.hidden = true;
    });
  }
})();
