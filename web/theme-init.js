// Thème choisi par l'utilisateur (clair par défaut), appliqué avant le premier rendu.
// Fichier séparé : la politique de sécurité (CSP) n'autorise pas les scripts en ligne.
try { if (localStorage.getItem("dl-theme") === "sombre") document.documentElement.dataset.theme = "sombre"; } catch (e) { /* stockage indisponible */ }
