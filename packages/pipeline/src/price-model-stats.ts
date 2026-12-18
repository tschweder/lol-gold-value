// Fills the display prices of the model-priced stats in data/model/stat-values.json (ultimate haste, basic ability
// haste, critical strike damage, physical vamp) by running the engine at the default scenario.
// The engine itself never reads these numbers: it recomputes them per scenario (SPEC §6.3).
// Needs data/generated/champion-kits.json; without it the step is skipped.
//
//   node packages/pipeline/src/price-model-stats.ts

import fs from 'node:fs';
import { P } from './paths.ts';
import { createEngine } from '../../engine/src/index.ts';
import type { EngineDebug } from '../../engine/src/index.ts';
import { findScenario, hasRealKits, loadAppData } from '../../engine/node/load-data.ts';
import type { StatValuesFile } from '../../engine/src/types.ts';
import { STAT_KEYS } from '../../engine/src/stat-keys.ts';

export async function priceModelStats(): Promise<string> {
  if (!hasRealKits()) return 'skipped: data/generated/champion-kits.json not present';
  const data = await loadAppData({ kits: 'real', models: [] });
  const engine = createEngine(data) as ReturnType<typeof createEngine> & { debug: EngineDebug };
  const scenario = findScenario(data.scenarios, 'mid-bruiser');
  const x = engine.debug.exchangeRates(scenario);
  const file = JSON.parse(fs.readFileSync(P.statValues, 'utf8')) as StatValuesFile;
  const round = (v: number) => Math.round(v * 100) / 100;
  const changed: string[] = [];
  for (const k of STAT_KEYS) {
    const sv = file.stats[k];
    if (!sv.pricing?.startsWith('model-')) continue;
    const price = round(x.prices[k]);
    sv.modelGoldPerPoint = price;
    if (sv.source === 'derived') sv.goldPerPoint = price;        // critDamagePercent keeps its wiki price of 0
    changed.push(`${k} ${price}`);
  }
  file.meta.modelPricesAt = `${scenario.id}, ${data.kits.length} champions: GPO ${round(x.GPO)} g per 1% offense, GPE ${round(x.GPE)} g per 1% effective health`;
  fs.writeFileSync(P.statValues, JSON.stringify(file, null, 1) + '\n');
  return `model prices at ${scenario.id}: ${changed.join(', ')}`;
}

if (import.meta.url === `file://${process.argv[1]}`) console.log(await priceModelStats());
