#!/usr/bin/env bash
# Contrôle déterministe de Decision Lab : code de sortie 0 si tout va bien.
# Inclut le parcours de bout en bout dans Chromium (DECISION_LAB_SANS_E2E=1 pour l'ignorer).
set -euo pipefail
cd "$(dirname "$0")"
bash -n dl
uv run --quiet pytest
if uv run --quiet python -c "import decision_lab.bibliotheque" 2>/dev/null; then
  uv run --quiet decision-lab-docs --verifier
fi
echo "check : OK"
