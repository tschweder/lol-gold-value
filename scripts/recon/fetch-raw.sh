#!/usr/bin/env bash
# Downloads the raw data snapshot into data/raw/ (about 110 MB).
# Downloads are treated as inert data: nothing fetched is ever executed.
#
#   bash scripts/recon/fetch-raw.sh            # fetch missing files only
#   FORCE=1 bash scripts/recon/fetch-raw.sh    # re-download everything
#   DDRAGON_VERSION=16.24.1 bash scripts/recon/fetch-raw.sh
#
# Afterwards run:  node scripts/recon/make-manifest.mjs
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
RAW="$HERE/../../data/raw"
UA="Mozilla/5.0"
MAX_BYTES=$((80 * 1024 * 1024))
mkdir -p "$RAW"

fetch_list() {
  node "$HERE/list-sources.mjs" | while IFS=$'\t' read -r rel url; do
    dest="$RAW/$rel"
    if [[ -s "$dest" && -z "${FORCE:-}" ]]; then continue; fi
    mkdir -p "$(dirname "$dest")"
    # Skip anything larger than ~80 MB (checked via HEAD when the server reports a size).
    size=$(curl -sSI -A "$UA" "$url" | awk 'tolower($1)=="content-length:"{gsub("\r","",$2); print $2}' | tail -1)
    if [[ -n "${size:-}" && "$size" -gt "$MAX_BYTES" ]]; then echo "SKIP (too large: $size) $rel"; continue; fi
    code=$(curl -sS -A "$UA" -o "$dest.part" -w "%{http_code}" "$url" || echo 000)
    if [[ "$code" == "200" ]]; then mv "$dest.part" "$dest"; echo "ok   $rel"; else rm -f "$dest.part"; echo "FAIL $code $rel $url"; fi
  done
}

fetch_list   # pass 1: index files (and everything that does not depend on them)
fetch_list   # pass 2: per-champion files derived from the index files
echo "done. now run: node scripts/recon/make-manifest.mjs"
