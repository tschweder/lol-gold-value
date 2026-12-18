#!/usr/bin/env bash
# Runs a recon script. Playwright is NOT installed here; we reuse an existing local copy
# (matching the preinstalled chromium-1248 browser) through NODE_PATH.
export NODE_PATH="${PLAYWRIGHT_NODE_PATH:-$(npm root -g)}"
cd "$(dirname "$0")" && exec node "$@"
