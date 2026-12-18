#!/usr/bin/env node
// Rotation-unchanged check for the damage-calculator fields (docs/SPEC-damage.md §1): `label`, `variantOf` / `variantWeight`,
// `variantCondition`, `blend`, `hits` and the icons are a different REPRESENTATION of the same kit, so the engine's fight model must
// give the same result. For every champion and every one of the twelve scenario presets, `offense.bySource` (autos, Q, W, E, R,
// passive) is computed through the SAME engine in the same call (the engine is only read) for
//   baseline = rotation-baseline-kits.json.gz: the kits generated with `node src/generate.ts --no-meta` (no calculator metadata),
//              after the one data correction of this round (coefficients rounded once instead of twice, see REVIEW.md §16)
//   current  = data/generated/champion-kits.json
// and every source must agree within 0.01 % (absolute floor 0.001 damage for sources near zero): exit code 1 otherwise.
// The same comparison against rotation-original-kits.json.gz (the kits before this round, 2026-12-04T21:52Z) is reported for
// information: it shows the effect of the coefficient-rounding correction alone.
//
//   npm run rotation:check     (inside packages/kits)  -> writes rotation-check.json
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ChampionKit } from '../src/types.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(here, '..');
const ROOT = path.resolve(PKG, '..', '..');
const { createEngine } = await import(path.join(ROOT, 'packages/engine/src/index.ts'));
const { loadAppData, findScenario } = await import(path.join(ROOT, 'packages/engine/node/load-data.ts'));

const TOL = 0.0001, FLOOR = 0.001;
const data = await loadAppData({ kits: 'real' });
const gz = (f: string) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PKG, f))).toString('utf8'));
const baseline: { meta: { generatedAt: string }; kits: ChampionKit[] } = gz('rotation-baseline-kits.json.gz');
const original: { meta: { generatedAt: string }; kits: ChampionKit[] } = gz('rotation-original-kits.json.gz');
const engineAfter = createEngine(data), engineBase = createEngine({ ...data, kits: baseline.kits }), engineOrig = createEngine({ ...data, kits: original.kits });
const SOURCES = ['autos', 'Q', 'W', 'E', 'R', 'passive'] as const;
const r2 = (x: number) => Math.round(x * 100) / 100;
const scenarios = (data.scenarios as { id: string }[]).map((x) => x.id);

function compare(ref: any) {
  const worst: Record<string, { scenario: string; source: string; before: number; after: number; rel: number }> = {};
  let maxRel = 0;
  for (const sid of scenarios) {
    const S = findScenario(data.scenarios, sid);
    for (const k of data.kits as ChampionKit[]) {
      const a = ref.championProfile(k.id, S).offense, b = engineAfter.championProfile(k.id, S).offense;
      for (const src of SOURCES) {
        const x = a.bySource[src], y = b.bySource[src], diff = Math.abs(x - y);
        if (diff <= FLOOR) continue;
        const rel = diff / Math.max(Math.abs(x), Math.abs(y), 1e-9);
        maxRel = Math.max(maxRel, rel);
        if (rel > (worst[k.id]?.rel ?? 0)) worst[k.id] = { scenario: sid, source: src, before: r2(x), after: r2(y), rel: Math.round(rel * 1e7) / 1e7 };
      }
    }
  }
  return { maxRel, worst };
}
const cur = compare(engineBase), orig = compare(engineOrig);
const failing = Object.entries(cur.worst).filter(([, w]) => w.rel > TOL).map(([id, w]) => ({ id, ...w }));
const out = {
  meta: { scenarios, tolerance: `${TOL * 100} % per source and scenario (floor ${FLOOR})`, baselineGeneratedAt: baseline.meta.generatedAt, champions: data.kits.length, failing: failing.length, largestRelativeDifference: cur.maxRel },
  failing,
  vsOriginal: { note: 'information only: the kits before this round vs now = the coefficient-rounding correction (REVIEW.md §16)', originalGeneratedAt: original.meta.generatedAt, largestRelativeDifference: orig.maxRel, champions: Object.entries(orig.worst).filter(([, w]) => w.rel > TOL).map(([id, w]) => ({ id, ...w })) },
};
fs.writeFileSync(path.join(PKG, 'rotation-check.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`rotation check: ${data.kits.length} champions x ${scenarios.length} presets, ${failing.length} outside ${TOL * 100} %, largest relative difference ${(cur.maxRel * 100).toFixed(5)} %`);
for (const x of failing) console.log(`  ${x.id}: ${x.scenario} ${x.source} ${x.before} -> ${x.after} (${(x.rel * 100).toFixed(4)} %)`);
console.log(`vs the kits before this round (information): largest ${(orig.maxRel * 100).toFixed(4)} %; ${out.vsOriginal.champions.map((c) => `${c.id} ${c.source} ${(c.rel * 100).toFixed(3)} % (${c.scenario})`).join(', ') || 'none'} above ${TOL * 100} %`);
if (failing.length) process.exit(1);
