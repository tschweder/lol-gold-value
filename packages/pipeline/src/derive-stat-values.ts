// Derives data/model/stat-values.json (SPEC §3): the wiki's stat prices, re-derived from the current item costs
// in data/generated/items.json. Where the wiki hand-rounds a constant (life steal, % magic pen, % move speed) the
// wiki constant is used as the price, so the stats-only number matches the wiki table exactly, and the exact
// re-derivation is stored next to it. A drift of more than 0.05 g between the two fails the run.
//
//   node packages/pipeline/src/derive-stat-values.ts

import fs from 'node:fs';
import path from 'node:path';
import { P, PATCH } from './paths.ts';
import { STAT_KEYS, STAT_LABELS } from '../../engine/src/stat-keys.ts';
import type { StatKey, Channel } from '../../engine/src/stat-keys.ts';
import type { ItemsFile, ItemRecord, StatValue, StatValueTable, StatValuesFile } from '../../engine/src/types.ts';

const items = (JSON.parse(fs.readFileSync(P.itemsOut, 'utf8')) as ItemsFile).items;
const byName = new Map(items.map((i) => [i.name, i]));
const item = (name: string): ItemRecord => {
  const it = byName.get(name);
  if (!it) throw new Error(`Anchor item "${name}" is not in items.json - the anchor table in derive-stat-values.ts needs a review`);
  return it;
};

// Constants that sit in passives (bin data values), read from the research inventory.
const sr = JSON.parse(fs.readFileSync(P.srItems, 'utf8')) as { items: { name: string; passives: { values: { key: string; value?: number }[] }[] }[] };
function passiveValue(itemName: string, key: string): number {
  const it = sr.items.find((i) => i.name === itemName);
  for (const p of it?.passives ?? []) for (const v of p.values) if (v.key === key && typeof v.value === 'number') return v.value;
  throw new Error(`Passive constant ${itemName}.${key} not found in sr-items.json`);
}

const wiki: Record<string, number> = {};
if (fs.existsSync(P.wikiStatValues)) {
  const w = JSON.parse(fs.readFileSync(P.wikiStatValues, 'utf8')) as { stats: { key: string; gold_per_point: number }[] };
  for (const s of w.stats) wiki[s.key] = s.gold_per_point;
}

const out = {} as StatValueTable;
const problems: string[] = [];
const price = (k: StatKey): number => {
  const v = out[k];
  if (!v) throw new Error(`derivation order: ${k} is needed before it is priced`);
  return v.rederived ?? v.goldPerPoint;
};
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

function anchor(key: StatKey, wikiKey: string, channel: Channel, unit: string, exact: number, derivation: string, extra: Partial<StatValue> = {}) {
  const w = wiki[wikiKey];
  let goldPerPoint = r6(exact);
  let text = derivation;
  if (w !== undefined) {
    if (Math.abs(w - exact) > 0.05) problems.push(`${key}: re-derived ${exact.toFixed(4)} g differs from the wiki constant ${w} (wiki key "${wikiKey}") - an anchor item changed price or stats`);
    goldPerPoint = w;
    if (Math.abs(w - exact) > 1e-5) text += ` The wiki stores ${w}; that constant is used so stat totals match the wiki table.`;
  }
  out[key] = { goldPerPoint, source: 'wiki-anchor', derivation: text, channel, label: STAT_LABELS[key], unit, wikiKey, rederived: r6(exact), pricing: 'fixed', ...extra };
}

/** Cheapest basic item granting only this stat: cost ÷ amount. */
function basic(key: StatKey, wikiKey: string, channel: Channel, unit: string, itemName: string, basket = true) {
  const it = item(itemName);
  const amount = it.stats[key];
  const keys = Object.keys(it.stats);
  if (!amount || keys.length !== 1) throw new Error(`${itemName} is expected to grant only ${key}; it grants ${JSON.stringify(it.stats)}`);
  anchor(key, wikiKey, channel, unit, it.cost.total / amount, `${itemName}: ${it.cost.total} g ÷ ${amount} = ${r6(it.cost.total / amount)} g.`, { inExchangeBasket: basket });
}

/** Composite item: (cost − stats already priced) ÷ amount of the new stat. */
function residual(key: StatKey, wikiKey: string, channel: Channel, unit: string, itemName: string, basket: boolean, amountOverride?: { amount: number; why: string }) {
  const it = item(itemName);
  let rest = it.cost.total;
  const parts: string[] = [];
  for (const [k, v] of Object.entries(it.stats) as [StatKey, number][]) {
    if (k === key) continue;
    rest -= v * price(k);
    parts.push(`${v} × ${r6(price(k))}`);
  }
  const amount = amountOverride?.amount ?? it.stats[key];
  if (!amount) throw new Error(`${itemName} no longer grants ${key}`);
  anchor(key, wikiKey, channel, unit, rest / amount,
    `${itemName}: (${it.cost.total} g − ${parts.join(' − ')}) ÷ ${amount} = ${r6(rest / amount)} g.${amountOverride ? ' ' + amountOverride.why : ''}`,
    { inExchangeBasket: basket });
}

// ---- basic reference items
basic('attackDamage', 'ad', 'offense', 'per 1 AD', 'Long Sword');
basic('abilityPower', 'ap', 'offense', 'per 1 AP', 'Amplifying Tome');
basic('abilityHaste', 'ah', 'offense', 'per 1 ability haste', 'Glowing Mote');
basic('attackSpeedPercent', 'as', 'offense', 'per 1% attack speed', 'Dagger');
basic('critChancePercent', 'crit', 'offense', 'per 1% critical strike chance', 'Cloak of Agility');
basic('health', 'hp', 'defense', 'per 1 health', 'Ruby Crystal');
basic('armor', 'armor', 'defense', 'per 1 armor', 'Cloth Armor');
basic('magicResist', 'mr', 'defense', 'per 1 magic resist', 'Null-Magic Mantle');
basic('mana', 'mana', 'offense', 'per 1 mana', 'Sapphire Crystal', false);
basic('baseManaRegenPercent', 'mp5', 'offense', 'per 1% base mana regen', 'Faerie Charm', false);
basic('baseHealthRegenPercent', 'hp5', 'utility', 'per 1% base health regen', 'Rejuvenation Bead', false);
basic('moveSpeedFlat', 'msflat', 'utility', 'per 1 move speed', 'Boots', false);

// ---- composite reference items
residual('lethality', 'lethality', 'offense', 'per 1 lethality', 'Serrated Dirk', true);
residual('armorPenPercent', 'armpen', 'offense', 'per 1% armor penetration', 'Last Whisper', true);
residual('magicPenPercent', 'mpen', 'offense', 'per 1% magic penetration', 'Blighting Jewel', true);
residual('magicPenFlat', 'mpenflat', 'offense', 'per 1 magic penetration', "Sorcerer's Shoes", true);
residual('lifeStealPercent', 'lifesteal', 'defense', 'per 1% life steal', 'Vampiric Scepter', false);
residual('healShieldPowerPercent', 'hsp', 'offense', 'per 1% heal and shield power', 'Forbidden Idol', false);
residual('tenacityPercent', 'tenacity', 'utility', 'per 1% tenacity', "Mercury's Treads", false);
{
  const base = item('Gluttonous Greaves').stats.omnivampPercent ?? 0;
  const perStack = passiveValue('Gluttonous Greaves', 'OmnivampOnTakedown');
  const stacks = passiveValue('Gluttonous Greaves', 'MaxStacks');
  residual('omnivampPercent', 'omnivamp', 'defense', 'per 1% omnivamp', 'Gluttonous Greaves', false,
    { amount: base + perStack * stacks, why: `The wiki anchors on the boots at full passive stacks: ${base}% + ${stacks} × ${perStack}% = ${base + perStack * stacks}%.` });
}
{
  const onHit = passiveValue('Recurve Bow', 'OnHitDamage');
  residual('onHitDamage', 'ohdmg', 'offense', 'per 1 on-hit damage', 'Recurve Bow', false,
    { amount: onHit, why: `The ${onHit} on-hit damage is Recurve Bow's passive (Sting). The wiki has this price but never applies it in its table; here it prices on-hit damage granted by passives.` });
}
{
  // Percent move speed: mean residual of four epic items ÷ mean % move speed.
  const names = ['Aether Wisp', 'Rectrix', 'Winged Moonplate', 'Zeal'];
  let sumResidual = 0, sumPct = 0;
  const parts: string[] = [];
  for (const n of names) {
    const it = item(n);
    let rest = it.cost.total;
    for (const [k, v] of Object.entries(it.stats) as [StatKey, number][]) if (k !== 'moveSpeedPercent') rest -= v * price(k);
    sumResidual += rest; sumPct += it.stats.moveSpeedPercent ?? 0;
    parts.push(`${n} ${r6(rest)}`);
  }
  const exact = (sumResidual / names.length) / (sumPct / names.length);
  anchor('moveSpeedPercent', 'ms', 'utility', 'per 1% move speed', exact,
    `Mean residual of four epic items (${parts.join(', ')}) ÷ their mean % move speed (${sumPct / names.length}) = ${r6(exact)} g.`, { inExchangeBasket: false });
}

// ---- wiki constants that cannot be re-derived from a current item
{
  const perHp5 = wiki['hp5flat'] ?? 36;
  out.healthRegenFlatPerSecond = {
    goldPerPoint: perHp5 * 5, source: 'wiki-anchor', channel: 'utility', label: STAT_LABELS.healthRegenFlatPerSecond, unit: 'per 1 health per second',
    wikiKey: 'hp5flat', pricing: 'fixed', inExchangeBasket: false,
    derivation: `Historical wiki constant: ${perHp5} g per 1 health per 5 seconds (old Rejuvenation Bead), i.e. ${perHp5 * 5} g per 1 health per second. No current item anchors it; the wiki still applies it to Doran's Shield.`,
  };
  out.critDamagePercent = {
    goldPerPoint: wiki['critdamage'] ?? 0, source: 'wiki-anchor', channel: 'offense', label: STAT_LABELS.critDamagePercent, unit: 'per 1% critical strike damage',
    wikiKey: 'critdamage', pricing: 'model-offense', inExchangeBasket: false,
    derivation: 'The wiki deliberately prices critical strike damage at 0, so the stats-only number keeps it at 0. The model values it separately as reference elasticity × GPO (SPEC §6.3) and reports that as an effect line.',
  };
}

// ---- stats the wiki does not price
{
  const sw = item('Boots of Swiftness');
  const ms = sw.stats.moveSpeedFlat ?? 0, sr25 = sw.stats.slowResistPercent ?? 0;
  const exact = (sw.cost.total - ms * price('moveSpeedFlat')) / sr25;
  out.slowResistPercent = {
    goldPerPoint: r6(exact), source: 'derived', channel: 'utility', label: STAT_LABELS.slowResistPercent, unit: 'per 1% slow resist', pricing: 'fixed', inExchangeBasket: false,
    derivation: `Not priced by the wiki. Market comparable, the way the wiki prices tenacity: Boots of Swiftness (${sw.cost.total} g − ${ms} × ${price('moveSpeedFlat')}) ÷ ${sr25} = ${r6(exact)} g. Reported as a grade-C effect line, never in the stats-only number.`,
  };
}
out.goldPer10 = {
  goldPerPoint: 90, source: 'derived', channel: 'utility', label: STAT_LABELS.goldPer10, unit: 'per 1 gold per 10 seconds', pricing: 'gold-income', inExchangeBasket: false,
  derivation: 'Not priced by the wiki. Valued as the gold it pays out: 6 gold per minute × scenario.minutesHeld (90 g at the default 15 minutes). Reported as an effect line, never in the stats-only number.',
};
const modelPriced = (key: StatKey, channel: Channel, unit: string, pricing: 'model-offense' | 'model-defense', derivation: string) => {
  out[key] = { goldPerPoint: 0, source: 'derived', channel, label: STAT_LABELS[key], unit, pricing, inExchangeBasket: false, derivation };
};
modelPriced('ultimateHaste', 'offense', 'per 1 ultimate haste', 'model-offense',
  'No wiki price. price = refO(ultimateHaste) × GPO: the offense gain of the top-quartile users per point, converted at the gold-per-1%-offense rate (SPEC §6.3). Scenario-dependent.');
modelPriced('basicAbilityHaste', 'offense', 'per 1 basic ability haste', 'model-offense',
  'No wiki price. price = refO(basicAbilityHaste) × GPO (SPEC §6.3). Scenario-dependent.');
modelPriced('physicalVampPercent', 'defense', 'per 1% physical vamp', 'model-defense',
  'The wiki only has a historical estimate (38.58 g). price = refE(physicalVampPercent) × GPE (SPEC §6.3). Scenario-dependent.');
out.summonerSpellHaste = {
  goldPerPoint: 15, source: 'derived', channel: 'utility', label: STAT_LABELS.summonerSpellHaste, unit: 'per 1 summoner spell haste', pricing: 'fixed', inExchangeBasket: false,
  derivation: 'Grade-C estimate, no wiki price and no item sells it alone. Set to 15 g: one point makes two long-cooldown buttons about 1% more available, which the model prices at roughly this for ultimate haste on its reference users (mid game). Adjust per item through the item tunables.',
};

for (const k of STAT_KEYS) if (!out[k]) problems.push(`no price entry for stat key ${k}`);

// Keep run-time model prices written by price-model-stats.ts when the anchors did not change.
let previous: StatValuesFile | undefined;
try { previous = JSON.parse(fs.readFileSync(P.statValues, 'utf8')) as StatValuesFile; } catch { /* first run */ }
const meta: StatValuesFile['meta'] = {
  patch: PATCH, generatedAt: new Date().toISOString(),
  note: 'Wiki anchors re-derived from data/generated/items.json. goldPerPoint of model-priced stats (pricing: model-*) is filled in by packages/pipeline/src/price-model-stats.ts for display; the engine recomputes it per scenario.',
};
if (previous) {
  for (const k of STAT_KEYS) {
    const p = previous.stats[k], n = out[k];
    if (p && n && n.pricing?.startsWith('model-')) {
      if (n.source === 'derived') n.goldPerPoint = p.goldPerPoint;
      if (p.modelGoldPerPoint !== undefined) n.modelGoldPerPoint = p.modelGoldPerPoint;
    }
  }
  if (previous.meta.modelPricesAt) meta.modelPricesAt = previous.meta.modelPricesAt;
  const strip = (t: StatValueTable) => JSON.stringify(t);
  if (strip(previous.stats) === strip(out)) meta.generatedAt = previous.meta.generatedAt;
}
const ordered = {} as StatValueTable;
for (const k of STAT_KEYS) if (out[k]) ordered[k] = out[k];

fs.mkdirSync(path.dirname(P.statValues), { recursive: true });
fs.writeFileSync(P.statValues, JSON.stringify({ meta, stats: ordered } satisfies StatValuesFile, null, 1) + '\n');
console.log(`stat-values.json: ${Object.keys(ordered).length} stats (${Object.values(ordered).filter((s) => s.source === 'wiki-anchor').length} wiki anchors)`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):`);
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}
