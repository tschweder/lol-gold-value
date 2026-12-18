// Build guard: the Riot fixtures (data/fixtures/riot/) are REAL players' match records for development only.
// Fails the build if any fixture match id or game id — or a fixture file — appears anywhere in dist/.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtureIds, FIXTURE_DIR } from './dev-riot-mock.mjs';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const ids = fixtureIds();
if (!ids.length) { console.log(`[fixture-check] no fixtures at ${FIXTURE_DIR} — nothing to check`); process.exit(0); }
// "NA1_5625991781" and its bare game id "5625991781"; plus the PUUIDs and Riot IDs inside the fixture files.
const needles = new Set(ids.flatMap((id) => [id, id.split('_')[1]]));
for (const id of ids) {
  const m = JSON.parse(await readFile(path.join(FIXTURE_DIR, `${id}.match.json`), 'utf8'));
  for (const p of m.info.participants) { if (p.puuid) needles.add(p.puuid); if (p.riotIdGameName && p.riotIdGameName.length >= 4) needles.add(`${p.riotIdGameName}#${p.riotIdTagline}`); }
}
const TEXT = /\.(html|js|mjs|css|json|xml|txt|svg|map|webmanifest)$/i;
const hits = [];
let files = 0;
async function walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { await walk(f); continue; }
    if (/\.(match|timeline)\.json$/i.test(e.name)) { hits.push(`${path.relative(dist, f)} (fixture file)`); continue; }
    if (!TEXT.test(e.name)) continue;
    files++;
    const s = await readFile(f, 'utf8');
    for (const n of needles) if (s.includes(n)) hits.push(`${path.relative(dist, f)} contains ${n.length > 20 ? `${n.slice(0, 12)}…` : n}`);
  }
}
await walk(dist);
if (hits.length) {
  console.error(`[fixture-check] FAILED — Riot fixture data found in dist/:\n  ${hits.slice(0, 20).join('\n  ')}`);
  process.exit(1);
}
console.log(`[fixture-check] ok — none of ${ids.length} fixture games (${needles.size} ids, PUUIDs and Riot IDs) appear in ${files} text files of dist/`);
