#!/usr/bin/env node
// Writes data/raw/MANIFEST.json: source URL, patch/version, fetch date, byte
// size and sha256 for every file of the raw snapshot.
//
//   node scripts/recon/make-manifest.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { RAW, readJson, writeJson } from './lib/util.mjs';
import { listSources } from './list-sources.mjs';

const urlOf = new Map(listSources());
const ddVersion = readJson(path.join(RAW, 'ddragon/item.json')).version;
const cdVersion = readJson(path.join(RAW, 'cdragon/content-metadata.json')).version;
const merakiIcon = Object.values(readJson(path.join(RAW, 'meraki/items.json')))[0]?.icon ?? '';
const merakiPatchHint = (/communitydragon\.org\/([^/]+)\//.exec(merakiIcon) || [])[1] ?? null;

// HTTP Last-Modified observed on 2026-12-04 (the CDNs do not expose a patch id).
const LAST_MODIFIED = {
  'meraki/items.json': 'Wed, 11 Feb 2026 08:31:01 GMT',
  'meraki/champions.json': 'Fri, 01 Aug 2025 08:37:37 GMT',
  'cdragon/items.cdtb.bin.json': 'Tue, 01 Dec 2026 00:58:18 GMT',
};

function versionFor(rel) {
  if (rel.startsWith('ddragon/')) return { patch: ddVersion, note: rel === 'ddragon/versions.json' ? 'version index (newest first)' : 'versioned CDN path' };
  if (rel.startsWith('cdragon/')) return { patch: cdVersion, note: 'raw.communitydragon.org "latest" alias; version from content-metadata.json' };
  if (rel === 'meraki/items.json') return { patch: `unversioned; icon URLs pin CommunityDragon ${merakiPatchHint}`, note: 'stale: last-modified 2026-02-11' };
  if (rel === 'meraki/champions.json') return { patch: 'unversioned; newest patchLastChanged = 25.15', note: 'stale: last-modified 2025-08-01; lacks Zaahen and Locke' };
  if (rel.startsWith('wiki/')) return { patch: 'live wiki (tracks current patch, edited by hand)', note: 'CC BY-SA content; used for cross-checks only' };
  return { patch: null };
}

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.name !== 'MANIFEST.json') out.push(p);
  }
  return out;
}

// Only files fetched by scripts/recon/fetch-raw.sh are covered. Other agents also
// store material under data/raw/wiki/ (gold-efficiency research); those files are
// theirs and are only counted here, not described.
const allPaths = walk(RAW).sort();
const covered = allPaths.filter((p) => urlOf.has(path.relative(RAW, p).split(path.sep).join('/')));
const notCovered = allPaths.filter((p) => !covered.includes(p)).map((p) => path.relative(RAW, p).split(path.sep).join('/'));
const files = covered
  .map((p) => {
    const rel = path.relative(RAW, p).split(path.sep).join('/');
    const buf = fs.readFileSync(p);
    const st = fs.statSync(p);
    return {
      path: rel,
      source: rel.split('/')[0],
      url: urlOf.get(rel) ?? null,
      ...versionFor(rel),
      fetchedAt: st.mtime.toISOString(),
      bytes: st.size,
      sha256: crypto.createHash('sha256').update(buf).digest('hex'),
      ...(LAST_MODIFIED[rel] ? { httpLastModified: LAST_MODIFIED[rel] } : {}),
    };
  });

const bySource = {};
for (const f of files) {
  const s = (bySource[f.source] ??= { files: 0, bytes: 0 });
  s.files++;
  s.bytes += f.bytes;
}
const manifest = {
  generatedBy: 'scripts/recon/make-manifest.mjs',
  generatedAt: new Date().toISOString(),
  fetchDate: files.map((f) => f.fetchedAt.slice(0, 10)).sort().pop(),
  livePatch: ddVersion,
  versions: { ddragon: ddVersion, cdragon: cdVersion, merakiItems: `icon paths pin ${merakiPatchHint}; last-modified 2026-02-11`, merakiChampions: 'newest patchLastChanged 25.15; last-modified 2025-08-01' },
  sizeLimitBytes: 80 * 1024 * 1024,
  skippedOverLimit: [],
  notFetchedOnPurpose: [
    'CommunityDragon champion skin bins (data/characters/<champ>/skins/*.bin.json) - cosmetic only',
    'Data Dragon per-champion files other than Karthus/Anivia - championFull.json already contains them',
    'Meraki per-champion / per-item files - identical content to the aggregate files and older (last-modified 2025-04-30)',
    'Icon images - referenced by URL pattern only (see docs/research/data-sources.md)',
  ],
  totals: { files: files.length, bytes: files.reduce((n, f) => n + f.bytes, 0), bySource },
  filesNotCoveredByThisManifest: {
    note: 'present under data/raw but not fetched by scripts/recon (written by other research tasks); see their own documentation',
    count: notCovered.length,
    directories: [...new Set(notCovered.map((p) => p.split('/').slice(0, -1).join('/')))].sort(),
  },
  files,
};
writeJson(path.join(RAW, 'MANIFEST.json'), manifest);
console.log(JSON.stringify({ ...manifest.totals, notCovered: manifest.filesNotCoveredByThisManifest, largest: files.slice().sort((a, b) => b.bytes - a.bytes).slice(0, 6).map((f) => `${f.path} ${f.bytes}`) }, null, 1));
