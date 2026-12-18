// Copies the pipeline / kits / model outputs into public/data/ (minified) so the
// built site fetches them from its own origin. Fails loudly when one is missing.
//
//   data/generated/items.json          → public/data/items.json          { meta, items: ItemRecord[] }
//   data/generated/models.json         → public/data/models.json         { meta, models: ItemModel[] }
//   data/generated/champion-kits.json  → public/data/champion-kits.json  { meta, kits: ChampionKit[] }
//   data/generated/scenarios.json      → public/data/scenarios.json      { meta, scenarios: Scenario[] }
//   data/model/stat-values.json        → public/data/stat-values.json    { meta, stats: StatValueTable }
//   data/generated/runes.json          → public/data/runes.json          { meta, trees, shardRows, runes } (RuneData)
//   data/generated/rune-models.json    → public/data/rune-models.json    { meta, models: RuneModel[] }
//   data/generated/rune-pages.json     → public/data/rune-pages.json     { championId: RunePage } (alternatives dropped)
//   data/generated/monsters.json       → public/data/monsters.json       { meta (levelByMinute, formula), smite, monsters } (Smite trainer; notes dropped)
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const repo = path.resolve(root, '../..');
const out = path.join(root, 'public/data');

const FILES = [
  ['data/generated/items.json', 'items.json', 'items'],
  ['data/generated/models.json', 'models.json', 'models'],
  ['data/generated/champion-kits.json', 'champion-kits.json', 'kits'],
  ['data/generated/scenarios.json', 'scenarios.json', 'scenarios'],
  ['data/model/stat-values.json', 'stat-values.json', 'stats'],
  ['data/generated/runes.json', 'runes.json', 'runes'],
  ['data/generated/rune-models.json', 'rune-models.json', 'models'],
  ['data/generated/rune-pages.json', 'rune-pages.json', null],
  ['data/generated/monsters.json', 'monsters.json', 'monsters'],
];
// The site shows one recommended page per champion; the alternatives stay in the pipeline output.
const SHRINK = {
  'rune-pages.json': (j) => Object.fromEntries(Object.entries(j).map(([k, v]) => { const { alternatives, ...page } = v ?? {}; return [k, page]; })),
  // The Smite trainer needs the level table, Smite and the monsters' health; the worked examples, notes and the
  // source disagreements stay in the pipeline output.
  'monsters.json': (j) => ({
    meta: { patch: j.meta.patch, growthFormula: j.meta.growthFormula, monsterLevel: j.meta.monsterLevel, levelByMinute: j.meta.levelByMinute },
    smite: j.smite,
    monsters: j.monsters.map(({ worked, notes, tags, armor, magicResist, attackDamage, attackSpeed, healthRegen, ...m }) => ({ ...m, healthRegen: healthRegen?.value ?? 0, byLevel: m.byLevel.map((b) => ({ level: b.level, health: b.health })) })),
  }),
};

await mkdir(out, { recursive: true });
const problems = [];
const sizes = [];
for (const [from, to, key] of FILES) {
  try {
    const json = JSON.parse(await readFile(path.join(repo, from), 'utf8'));
    if (key ? json?.[key] == null : !json || typeof json !== 'object') { problems.push(`${from}: no "${key ?? 'pages'}"`); continue; }
    const text = JSON.stringify(SHRINK[to] ? SHRINK[to](json) : json);
    await writeFile(path.join(out, to), text);
    sizes.push(`${to} ${(text.length / 1024).toFixed(0)} kB`);
  } catch (e) {
    problems.push(`${from}: ${e.code === 'ENOENT' ? 'missing' : e.message}`);
  }
}
if (problems.length) {
  console.error(`[data] cannot prepare public/data:\n  - ${problems.join('\n  - ')}`);
  process.exit(1);
}
console.log(`[data] copied pipeline outputs into public/data (${sizes.join(', ')})`);

// Ability / passive icons named by the kits must exist under public/img (the pipeline fetches them).
try {
  const { existsSync } = await import('node:fs');
  const kits = JSON.parse(await readFile(path.join(out, 'champion-kits.json'), 'utf8')).kits;
  const missing = [];
  for (const k of kits) {
    for (const s of ['Q', 'W', 'E', 'R']) { const f = k.abilities?.[s]?.icon; if (f && !existsSync(path.join(root, 'public/img/spell', f))) missing.push(`spell/${f}`); }
    const p = k.passive?.icon; if (p && !existsSync(path.join(root, 'public/img/passive', p))) missing.push(`passive/${p}`);
  }
  const runes = JSON.parse(await readFile(path.join(out, 'runes.json'), 'utf8'));
  for (const r of [...runes.runes, ...runes.trees]) if (r.icon && !existsSync(path.join(root, 'public/img/rune', r.icon))) missing.push(`rune/${r.icon}`);
  if (missing.length) console.warn(`[data] ${missing.length} ability/passive icons named by the kits are missing under public/img (the cards fall back to no icon): ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ', …' : ''}`);
} catch { /* icons are optional */ }
