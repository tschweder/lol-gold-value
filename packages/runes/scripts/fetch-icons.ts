#!/usr/bin/env node
// Self-hosts rune, stat-shard and tree icons in apps/web/public/img/rune/<id>.png.
//   runes and trees: Data Dragon 16.23.1 (runesReforged.json icon paths, https://ddragon.leagueoflegends.com/cdn/img/<path>)
//   stat shards:     CommunityDragon 16.23 (perks.json iconPath, lower-cased under plugins/rcp-be-lol-game-data/global/default/v1/)
// Downloads go to a fresh scratch directory first; only files that are real PNGs (magic bytes) are copied.
//
//   npm run fetch:icons      (skips icons that already exist)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..', '..', '..');
const OUT = path.join(ROOT, 'apps/web/public/img/rune');
const runes = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/generated/runes.json'), 'utf8'));
const reforged: any[] = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/raw/ddragon/runesReforged.json'), 'utf8'));
const perks: any[] = JSON.parse(fs.readFileSync(path.join(here, '..', 'raw/perks.json'), 'utf8'));
const jobs: { file: string; url: string }[] = [];
for (const t of reforged) jobs.push({ file: `${t.id}.png`, url: `https://ddragon.leagueoflegends.com/cdn/img/${t.icon}` });
for (const t of reforged) for (const sl of t.slots) for (const ru of sl.runes) jobs.push({ file: `${ru.id}.png`, url: `https://ddragon.leagueoflegends.com/cdn/img/${ru.icon}` });
for (const r of runes.runes) if (r.tree === 'Shards') {
  const p = perks.find((x) => x.id === r.id);
  jobs.push({ file: `${r.id}.png`, url: `https://raw.communitydragon.org/16.23/plugins/rcp-be-lol-game-data/global/default/v1/${String(p.iconPath).replace('/lol-game-data/assets/v1/', '').toLowerCase()}` });
}
const needed = new Set([...runes.runes.map((r: any) => r.icon), ...runes.trees.map((t: any) => t.icon)]);
for (const n of needed) if (!jobs.some((j) => j.file === n)) throw new Error(`no source for icon ${n}`);
fs.mkdirSync(OUT, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rune-icons-'));
let got = 0;
for (const j of jobs) {
  if (!needed.has(j.file) || fs.existsSync(path.join(OUT, j.file))) continue;
  const res = await fetch(j.url);
  if (!res.ok) throw new Error(`${j.url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error(`${j.url}: not a PNG`);
  fs.writeFileSync(path.join(tmp, j.file), buf);
  fs.copyFileSync(path.join(tmp, j.file), path.join(OUT, j.file));
  got++;
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`rune icons: ${got} downloaded, ${needed.size} needed, ${fs.readdirSync(OUT).filter((f) => f.endsWith('.png')).length} in ${path.relative(ROOT, OUT)}`);
