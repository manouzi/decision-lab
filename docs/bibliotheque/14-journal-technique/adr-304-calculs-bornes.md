---
titre: "ADR 304 — Calculs lourds bornés et mesurés"
resume: "Hors de la boucle d'événements, au plus MAX_FILS_CALCUL à la fois, tirages plafonnés."
duree: 5
ordre: 304
auteur: "architecture"
---

**Statut :** accepté (2027-01-01). **Décideur :** architecture.

## Contexte
Machine partagée (12 fils, deux autres projets). FastAPI exécute les routes `def` dans un
groupe de 40 fils : sans borne, des simulations simultanées satureraient le processeur.

## Décision
- `decision_lab.calcul.calcul_lourd` : sémaphore de `MAX_FILS_CALCUL` (2 par défaut) ; attente
  au plus 30 s puis 503 explicite ; durée des 50 derniers appels par fonction, exposée par
  `GET /api/systeme/performances`.
- `plafonner_tirages(n)` : entier entre 10 et `MAX_TIRAGES` (200 000 par défaut).
- Fils plutôt que processus : NumPy libère le verrou global pendant les calculs vectorisés, et
  on évite le coût de démarrage et de sérialisation. `MAX_PROCESSUS` (4) reste le plafond pour
  un éventuel calcul multiprocessus explicite.
- Temps de réponse des API courantes vérifié (< 300 ms) par `tests/test_architecture_e2e.py`.

## À faire par les propriétaires des routes de simulation
Décorer les routes lourdes par `@calcul_lourd` (sous le décorateur de route) et borner les
tirages par `plafonner_tirages`.
