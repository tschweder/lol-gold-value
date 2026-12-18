#!/usr/bin/env bash
# Rebuilds every research artefact from the raw snapshot (no network access).
#   bash scripts/recon/run-all.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
node "$HERE/make-manifest.mjs" > /dev/null
node "$HERE/build-sr-items.mjs" > /dev/null
node "$HERE/build-taxonomy.mjs" > /dev/null
node "$HERE/build-stat-keys.mjs" > /dev/null
node "$HERE/build-champion-assessment.mjs" > /dev/null
node "$HERE/wiki-spotcheck.mjs" > /dev/null
node "$HERE/crosscheck-passive-numbers.mjs" > /dev/null
node "$HERE/render-report.mjs" > /dev/null
echo "rebuilt: data/raw/MANIFEST.json, data/research/*.json and docs/research/data-sources.md"
