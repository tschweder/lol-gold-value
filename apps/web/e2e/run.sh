#!/usr/bin/env bash
# End-to-end check against `vite preview` of the production build.
#
#   npm run build && npm run e2e            # all flows, screenshots → e2e/screens/
#
# Playwright is NOT a dependency of this project. Like scripts/recon-ui/run.sh we
# reuse an existing local copy whose version matches the preinstalled Chromium
# (override with PLAYWRIGHT_NODE_PATH). No browsers are downloaded.
set -euo pipefail
cd "$(dirname "$0")/.."
export NODE_PATH="${PLAYWRIGHT_NODE_PATH:-$(npm root -g)}"
PORT="${PORT:-4173}"
export BASE_URL="http://localhost:${PORT}"

[ -f dist/index.html ] || { echo "dist/ is missing — run 'npm run build' first" >&2; exit 2; }

npx vite preview --port "$PORT" --strictPort >/tmp/gv-preview.log 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true' EXIT
for _ in $(seq 1 50); do curl -sf "$BASE_URL/" >/dev/null && break; sleep 0.2; done

node e2e/flows.cjs "$@"
