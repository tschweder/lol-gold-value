#!/usr/bin/env node
// Ultimate table for REVIEW.md: all champions, kit data of the R slot plus what the ENGINE makes of it
// (ultimate share of offense, availability and ultimate-haste fit in the default scenario, mid-bruiser).
//
//   npm run ultimates        (inside packages/kits)  -> writes ultimates-table.json, which `npm run review` prints
//
// The engine is only READ here (packages/engine/src, packages/engine/node/load-data.ts); nothing of it is modified.
// "firstPass" columns: the kits file exactly as the first pass left it (first-pass-kits.json.gz, generated 2026-12-04T17:04:53Z, never
// regenerated) run through the SAME engine in the same call, so before and after always differ by the kit data only — the engine itself
// is being changed by another agent.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ChampionKit } from '../src/types.ts';
import { describePart } from '../src/lib/heuristics.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(here, '..');
const ROOT = path.resolve(PKG, '..', '..');
const { createEngine } = await import(path.join(ROOT, 'packages/engine/src/index.ts'));
const { loadAppData, findScenario } = await import(path.join(ROOT, 'packages/engine/node/load-data.ts'));

const data = await loadAppData({ kits: 'real' });
const engine = createEngine(data);
const firstKits: ChampionKit[] = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PKG, 'first-pass-kits.json.gz'))).toString('utf8')).kits;
const firstEngine = createEngine({ ...data, kits: firstKits });
const scenarioId = 'mid-bruiser';
const S = findScenario(data.scenarios, scenarioId);
const kitsFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/generated/champion-kits.json'), 'utf8'));
const r = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
const rows = (kitsFile.kits as ChampionKit[]).map((k) => {
  const p = engine.championProfile(k.id, S);
  const fp = firstEngine.championProfile(k.id, S);
  const R = k.abilities.R;
  return {
    id: k.id, archetype: k.archetype, ultimate: R.name,
    cooldown: R.cooldown, isToggle: R.isToggle, charges: R.charges ?? null, cooldownIgnoresHaste: !!R.cooldownIgnoresHaste,
    targeting: R.targeting + (R.maxTargets !== undefined ? `(max ${R.maxTargets})` : ''),
    parts: R.parts.map(describePart),
    utilityShare: R.utilityShare ?? null,
    engine: {
      offense: Math.round(p.offense.total),
      cooldownAtLoadout: r(p.ultimate.cooldown, 1), availability: r(p.ultimate.availability),
      ultimateShare: r(p.ultimate.shareOfOffense), ultimateHasteFit: r(p.statFit.ultimateHaste!.fit), ultimateHasteFitUnclamped: r(p.statFit.ultimateHaste!.unclamped),
    },
    firstPass: { offense: Math.round(fp.offense.total), ultimateShare: r(fp.ultimate.shareOfOffense), ultimateHasteFit: r(fp.statFit.ultimateHaste!.fit), availability: r(fp.ultimate.availability) },
  };
});
const out = {
  meta: { patch: kitsFile.meta.patch, kitsGeneratedAt: kitsFile.meta.generatedAt, scenario: scenarioId, fightInterval: S.fightInterval, fightDuration: S.fightDuration, level: S.level,
    note: 'engine numbers are what packages/engine computes when this script is run (it is being changed by another agent); "firstPass" = the first-pass kits file (first-pass-kits.json.gz) run through the same engine in the same call' },
  rows,
};
fs.writeFileSync(path.join(PKG, 'ultimates-table.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`ultimates-table.json written: ${rows.length} ultimates, scenario ${scenarioId}`);
