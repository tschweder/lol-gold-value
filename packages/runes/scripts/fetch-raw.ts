#!/usr/bin/env node
// Downloads the raw rune sources into packages/runes/raw (data only: JSON, parsed by src/generate.ts, never executed).
// Pinned to the CommunityDragon 16.23 build (same content build as data/raw: 16.23.8418428).
//
//   npm run fetch:raw        (refuses to overwrite: delete raw/<file> first to refresh it)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const RAW = path.resolve(here, '..', 'raw');
const BASE = 'https://raw.communitydragon.org/16.23';
export const FILES = [
  'plugins/rcp-be-lol-game-data/global/default/v1/perks.json',
  'plugins/rcp-be-lol-game-data/global/default/v1/perkstyles.json',
  'plugins/rcp-be-lol-game-data/global/default/v1/champion-rune-recommendations.json',
  'plugins/rcp-be-lol-game-data/global/default/v1/championperkstylemap.json',
  'game/perks.cdtb.bin.json',
  'game/gameplay.playerperks.bin.json',
];
fs.mkdirSync(RAW, { recursive: true });
const meta = await (await fetch(`${BASE}/content-metadata.json`)).json() as { version: string };
console.log(`CommunityDragon 16.23 content build ${meta.version}`);
for (const f of FILES) {
  const out = path.join(RAW, path.basename(f));
  if (fs.existsSync(out)) { console.log(`skip ${path.basename(f)} (exists)`); continue; }
  const res = await fetch(`${BASE}/${f}`);
  if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
  const text = await res.text();
  JSON.parse(text); // must be JSON
  fs.writeFileSync(out, text);
  console.log(`${path.basename(f)}: ${text.length} bytes`);
}
fs.writeFileSync(path.join(RAW, 'SOURCES.json'), JSON.stringify({ fetched: new Date().toISOString().slice(0, 10), base: BASE, contentBuild: meta.version, files: FILES }, null, 1) + '\n');
