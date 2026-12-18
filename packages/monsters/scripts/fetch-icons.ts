#!/usr/bin/env node
// Self-hosts the Smite icons in apps/web/public/img/summoner/ and the epic monster icons in apps/web/public/img/monster/.
// Sources are listed (with why) in src/icons.ts. Downloads go to a fresh scratch directory first; only files that are
// real PNGs (magic bytes) are copied.
//
//   npm run fetch:icons      (skips icons that already exist)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MONSTER_ICONS, SUMMONER_ICONS } from '../src/icons.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..', '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'monster-icons-'));
let got = 0;
for (const [dir, list] of [['summoner', SUMMONER_ICONS], ['monster', MONSTER_ICONS]] as const) {
  const out = path.join(ROOT, 'apps/web/public/img', dir);
  fs.mkdirSync(out, { recursive: true });
  for (const [file, url] of Object.entries(list)) {
    if (fs.existsSync(path.join(out, file))) continue;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error(`${url}: not a PNG`);
    fs.writeFileSync(path.join(tmp, file), buf);
    fs.copyFileSync(path.join(tmp, file), path.join(out, file));
    got++;
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`icons: ${got} downloaded; img/summoner ${Object.keys(SUMMONER_ICONS).length}, img/monster ${Object.keys(MONSTER_ICONS).length}`);
