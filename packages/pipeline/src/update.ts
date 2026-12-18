// `npm run data:update` - the whole item pipeline, re-runnable for a new patch:
//
//   1. (default) fetch missing raw files and rebuild the research inventory from the game bins
//        bash scripts/recon/fetch-raw.sh ; node scripts/recon/make-manifest.mjs ; node scripts/recon/build-sr-items.mjs
//      --refetch   force a fresh download of every raw file (new patch)
//      --offline   skip step 1 entirely: rebuild from the data/research/sr-items.json already on disk
//   2. data/generated/items.json
//   3. item + champion icons (missing files only; --refetch re-downloads)
//   4. data/model/stat-values.json and scenarios.json (+ packages/engine/docs/scenarios.md)
//   5. model stubs for new items and new runes (runes.json, written by packages/runes), packages/models/src/index.ts
//      and runes/index.ts, data/generated/models.json and rune-models.json
//   6. display prices of the model-priced stats (needs the kits file)
//   7. data:validate - fails loudly on items without a model, changed passive text, unknown stat keys

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { P, ROOT } from './paths.ts';

const args = new Set(process.argv.slice(2));
const offline = args.has('--offline');
const refetch = args.has('--refetch');

function run(label: string, cmd: string, cmdArgs: string[], env: Record<string, string> = {}, allowFail = false): boolean {
  console.log(`\n== ${label}`);
  const res = spawnSync(cmd, cmdArgs, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } });
  if (res.status !== 0) {
    console.error(`!! ${label} failed (exit ${res.status})`);
    if (!allowFail) process.exit(res.status ?? 1);
    return false;
  }
  return true;
}
const node = (label: string, script: string, scriptArgs: string[] = [], allowFail = false) => run(label, process.execPath, [path.join(ROOT, script), ...scriptArgs], {}, allowFail);

if (!offline) {
  if (!fs.existsSync(path.join(P.reconDir, 'fetch-raw.sh'))) { console.error('scripts/recon/fetch-raw.sh is missing; use --offline'); process.exit(1); }
  run('1a. fetch raw snapshot', 'bash', [path.join(P.reconDir, 'fetch-raw.sh')], refetch ? { FORCE: '1' } : {});
  node('1b. raw manifest', 'scripts/recon/make-manifest.mjs');
  node('1c. Summoner\'s Rift item inventory from the game bins', 'scripts/recon/build-sr-items.mjs');
} else console.log('== 1. skipped (--offline): using data/research/sr-items.json as is');

node('2. items.json', 'packages/pipeline/src/build-items.ts');
node('3. icons', 'packages/pipeline/src/fetch-icons.ts', refetch ? ['--force'] : []);
node('4a. stat values', 'packages/pipeline/src/derive-stat-values.ts');
node('4b. scenarios', 'packages/pipeline/src/derive-scenarios.ts');
node('5a. model stubs + index', 'packages/pipeline/src/generate-model-stubs.ts');
node('5b. models.json', 'packages/pipeline/src/export-models.ts');
node('6. model-priced stats', 'packages/pipeline/src/price-model-stats.ts', [], true);
const ok = node('7. validate', 'packages/pipeline/src/validate.ts', [], true);
if (!ok) { console.error('\ndata:update finished with validation errors - see the lists above.'); process.exit(1); }
console.log('\ndata:update OK');
