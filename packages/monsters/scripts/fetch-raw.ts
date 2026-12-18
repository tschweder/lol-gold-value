#!/usr/bin/env node
// Downloads the raw monster / Smite sources into packages/monsters/raw (data only: JSON, parsed by
// src/generate.ts, never executed). Pinned to the CommunityDragon 16.23 build (same content build as
// data/raw: 16.23.8418428). Data Dragon summoner.json and items.cdtb.bin.json are read from data/raw.
//
//   npm run fetch:raw        (refuses to overwrite: delete raw/<file> first to refresh it)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const RAW = path.resolve(here, '..', 'raw');
const BASE = 'https://raw.communitydragon.org/16.23';
const CHARS = [
  'sru_baron', 'sru_dragon_air', 'sru_dragon_chemtech', 'sru_dragon_earth', 'sru_dragon_fire',
  'sru_dragon_hextech', 'sru_dragon_water', 'sru_dragon_elder', 'sru_dragon_ruined', 'sru_dragon',
  'sru_riftherald', 'sru_horde', 'sru_atakhan',
];
export const FILES = [
  ...CHARS.map(c => `game/data/characters/${c}/${c}.bin.json`),
  'game/data/maps/shipping/map11/map11.bin.json',
  'game/gameplay.lolsrneutraltimerviewcontrolleratakhan.bin.json',
  'game/gameplay.lolubneutraltimerviewcontrollergrubbies.bin.json',
  'game/gameplay.lolsrspectatorneutraltimerviewcontroller.bin.json',
  'plugins/rcp-be-lol-game-data/global/default/v1/summoner-spells.json',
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
