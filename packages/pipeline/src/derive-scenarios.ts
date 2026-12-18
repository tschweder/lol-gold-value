// Derives data/model/scenarios.json (SPEC §5): twelve presets = {early 6, mid 11, late 16, full 18} × {squishy, bruiser, tank}.
// The `full` stage (fix round 3) is a finished six-item build: builds are judged at the stage whose gold is nearest their cost.
// Everything numeric comes from data: champion base stats by class (champion-assessment.json + Data Dragon tags),
// item costs (items.json), the archetype loadout templates (engine) and the wiki stat prices.
// The assumptions that are NOT data (items owned per level, fight shape) are listed in ASSUMPTIONS and
// documented in packages/engine/docs/scenarios.md, which this script also writes.
//
//   node packages/pipeline/src/derive-scenarios.ts

import fs from 'node:fs';
import path from 'node:path';
import { P, PATCH, ROOT } from './paths.ts';
import { growthFactor } from '../../engine/src/stats.ts';
import { LOADOUT_TEMPLATES } from '../../engine/src/loadout.ts';
import type { Archetype } from '../../engine/src/kit-types.ts';
import type { ItemsFile, Scenario, StatValuesFile } from '../../engine/src/types.ts';

const ASSUMPTIONS = {
  levels: { early: 6, mid: 11, late: 16, full: 18 } as Record<string, number>,
  /** Items owned at each stage (judgment). Gold comes from the median cost of each item class. */
  itemsOwned: {
    early: { starter: 1, basic: 1, epic: 1, bootsTier1: 1, bootsTier2: 0, legendary: 0 },
    mid: { starter: 0, basic: 0, epic: 0, bootsTier1: 0, bootsTier2: 1, legendary: 2 },
    late: { starter: 0, basic: 0, epic: 0, bootsTier1: 0, bootsTier2: 1, legendary: 4 },
    full: { starter: 0, basic: 0, epic: 0, bootsTier1: 0, bootsTier2: 1, legendary: 5 },
  } as Record<string, Record<string, number>>,
  fightDuration: 10, fightInterval: 90, minutesHeld: 15, avgHealthPercent: 50, targetsHit: 1.5, alliesAffected: 2,
  incoming: { physical: 0.5, magic: 0.45, true: 0.05 },
};

const TARGET_CLASSES: Record<string, { label: string; tags: string[]; archetypes: Archetype[] }> = {
  squishy: { label: 'squishy', tags: ['Marksman', 'Mage', 'Assassin', 'Support'], archetypes: ['marksman', 'mage', 'assassin', 'enchanter'] },
  bruiser: { label: 'bruiser', tags: ['Fighter'], archetypes: ['fighter'] },
  tank: { label: 'tank', tags: ['Tank'], archetypes: ['tank'] },
};
const TAG_TO_ARCHETYPE: Record<string, Archetype> = { Marksman: 'marksman', Mage: 'mage', Assassin: 'assassin', Support: 'enchanter', Fighter: 'fighter', Tank: 'tank' };

const median = (xs: number[]): number => {
  const a = [...xs].sort((x, y) => x - y);
  const n = a.length;
  return n === 0 ? 0 : n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
};
const mean = (xs: number[]): number => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
const round = (x: number, to: number) => Math.round(x / to) * to;

const items = (JSON.parse(fs.readFileSync(P.itemsOut, 'utf8')) as ItemsFile).items;
const prices = (JSON.parse(fs.readFileSync(P.statValues, 'utf8')) as StatValuesFile).stats;
const assessment = JSON.parse(fs.readFileSync(P.championAssessment, 'utf8')) as { champions: { key: string; stats: Record<string, number> }[] };
const ddragon = JSON.parse(fs.readFileSync(P.ddragonChampions, 'utf8')) as { data: Record<string, { tags: string[] }> };

// ---- gold budgets from item costs
const shop = items.filter((i) => i.purchasable && i.availability === 'shop');
const medianCost = {
  starter: median(shop.filter((i) => i.class === 'starter').map((i) => i.cost.total)),
  basic: median(shop.filter((i) => i.class === 'basic').map((i) => i.cost.total)),
  epic: median(shop.filter((i) => i.class === 'epic').map((i) => i.cost.total)),
  legendary: median(shop.filter((i) => i.class === 'legendary').map((i) => i.cost.total)),
  bootsTier1: median(items.filter((i) => i.class === 'boots' && i.bootsTier === 1).map((i) => i.cost.total)),
  bootsTier2: median(items.filter((i) => i.class === 'boots' && i.bootsTier === 2).map((i) => i.cost.total)),
};
const moveSpeedGold = {
  bootsTier1: median(items.filter((i) => i.class === 'boots' && i.bootsTier === 1).map((i) => (i.stats.moveSpeedFlat ?? 0) * prices.moveSpeedFlat.goldPerPoint)),
  bootsTier2: median(items.filter((i) => i.class === 'boots' && i.bootsTier === 2).map((i) => (i.stats.moveSpeedFlat ?? 0) * prices.moveSpeedFlat.goldPerPoint)),
};
const budget: Record<string, { total: number; moveSpeed: number; baseline: number }> = {};
for (const [stage, owned] of Object.entries(ASSUMPTIONS.itemsOwned)) {
  let total = 0;
  for (const [cls, n] of Object.entries(owned)) total += n * medianCost[cls as keyof typeof medianCost];
  const ms = owned.bootsTier1 * moveSpeedGold.bootsTier1 + owned.bootsTier2 * moveSpeedGold.bootsTier2;
  budget[stage] = { total, moveSpeed: ms, baseline: round(total - ms, 50) };
}

// ---- class base stats
const primaryTag = (id: string) => ddragon.data[id]?.tags?.[0];
function classBase(tags: string[], level: number) {
  const members = assessment.champions.filter((c) => tags.includes(primaryTag(c.key) ?? ''));
  const f = growthFactor(level);
  return {
    count: members.length,
    health: mean(members.map((c) => c.stats.hp + c.stats.hpPerLevel * f)),
    armor: mean(members.map((c) => c.stats.armor + c.stats.armorPerLevel * f)),
    magicResist: mean(members.map((c) => c.stats.magicResist + c.stats.magicResistPerLevel * f)),
    members,
  };
}
/** Defensive stats the class buys with the stage budget: the archetype templates, weighted by class size. */
function classItems(cls: typeof TARGET_CLASSES[string], gold: number) {
  const weights: [Archetype, number][] = cls.tags.map((t) => [TAG_TO_ARCHETYPE[t], assessment.champions.filter((c) => primaryTag(c.key) === t).length]);
  const totalW = weights.reduce((s, [, w]) => s + w, 0);
  const out = { health: 0, armor: 0, magicResist: 0 };
  for (const [arch, w] of weights) {
    // AD and AP variants buy the same defensive shares in every template except marksman / mage; average the two.
    for (const variant of ['AD', 'AP'] as const) {
      const t = LOADOUT_TEMPLATES[arch][variant];
      for (const k of ['health', 'armor', 'magicResist'] as const) out[k] += (w / totalW) * 0.5 * (t[k] ?? 0) * gold / prices[k].goldPerPoint;
    }
  }
  return out;
}

const scenarios: Scenario[] = [];
const table: string[] = [];
for (const [stage, level] of Object.entries(ASSUMPTIONS.levels)) {
  for (const [clsId, cls] of Object.entries(TARGET_CLASSES)) {
    const base = classBase(cls.tags, level);
    const bought = classItems(cls, budget[stage].baseline);
    const target = {
      maxHealth: round(base.health + bought.health, 10),
      armor: Math.round(base.armor + bought.armor),
      magicResist: Math.round(base.magicResist + bought.magicResist),
      avgHealthPercent: ASSUMPTIONS.avgHealthPercent,
    };
    scenarios.push({
      id: `${stage}-${clsId}`,
      label: stage === 'full' ? `Full build (level ${level}) vs ${cls.label}` : `${stage[0].toUpperCase()}${stage.slice(1)} game (level ${level}) vs ${cls.label}`,
      level,
      fightDuration: ASSUMPTIONS.fightDuration, fightInterval: ASSUMPTIONS.fightInterval, minutesHeld: ASSUMPTIONS.minutesHeld,
      target,
      targetsHit: ASSUMPTIONS.targetsHit, alliesAffected: ASSUMPTIONS.alliesAffected,
      incoming: ASSUMPTIONS.incoming,
      baselineGold: budget[stage].baseline,
    });
    table.push(`| ${stage}-${clsId} | ${level} | ${base.count} | ${base.health.toFixed(0)} / ${base.armor.toFixed(1)} / ${base.magicResist.toFixed(1)} | +${bought.health.toFixed(0)} / +${bought.armor.toFixed(1)} / +${bought.magicResist.toFixed(1)} | **${target.maxHealth} / ${target.armor} / ${target.magicResist}** | ${budget[stage].baseline} |`);
  }
}
// default first for consumers that take scenarios[0]: mid vs bruiser
scenarios.sort((a, b) => (a.id === 'mid-bruiser' ? -1 : b.id === 'mid-bruiser' ? 1 : 0));

fs.mkdirSync(path.dirname(P.scenarios), { recursive: true });
fs.writeFileSync(P.scenarios, JSON.stringify({ meta: { patch: PATCH, default: 'mid-bruiser', derivedBy: 'packages/pipeline/src/derive-scenarios.ts', doc: 'packages/engine/docs/scenarios.md' }, scenarios }, null, 1) + '\n');
fs.mkdirSync(path.join(ROOT, 'data/generated'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data/generated/scenarios.json'), JSON.stringify({ meta: { patch: PATCH, default: 'mid-bruiser', copyOf: 'data/model/scenarios.json' }, scenarios }, null, 1) + '\n');

// ---- documentation
const tpl = (a: Archetype) => (['AD', 'AP'] as const).map((v) => `${v}: ` + Object.entries(LOADOUT_TEMPLATES[a][v]).map(([k, s]) => `${k} ${(s * 100).toFixed(0)}%`).join(', ')).join('<br>');
const md = `# Scenario presets - how the numbers were derived

Generated by \`packages/pipeline/src/derive-scenarios.ts\` (patch ${PATCH}). Do not edit by hand; change the script
and re-run \`npm run data:model\`.

A scenario is the fight every passive and every champion-specific number is evaluated in (SPEC §5). There are twelve
presets: four stages (level 6 / 11 / 16, and a finished six-item build at level 18) against three kinds of target
(squishy, bruiser, tank). The default is **mid-bruiser**. A build is judged at the stage whose \`baselineGold\` is
nearest its cost (\`EvalContext.matchStageToBuild\`, \`engine.stageForCost\`).

## What is data and what is judgment

| Quantity | Source |
|---|---|
| Target base health / armor / magic resist | mean base stats of the class at the stage's level: \`data/research/champion-assessment.json\` (game bins), class = primary Data Dragon tag |
| Target bonus health / armor / magic resist | what the class's loadout template buys with the stage's baseline gold, at the wiki stat prices |
| Item costs | median cost per item class in \`data/generated/items.json\` |
| Per-level growth | \`base + growth × (L − 1) × (0.7025 + 0.0175 × (L − 1))\` - the game's stat growth curve (a game rule, not in the snapshot) |
| **Judgment:** items owned at each stage | early: starter + one basic + one epic + Boots; mid: two legendaries + tier-2 boots; late: four legendaries + tier-2 boots; full: five legendaries + tier-2 boots (six slots) |
| **Judgment:** fight shape | ${ASSUMPTIONS.fightDuration} s of sustained combat, a fight every ${ASSUMPTIONS.fightInterval} s, ${ASSUMPTIONS.targetsHit} enemies hit by area effects, ${ASSUMPTIONS.alliesAffected} allies in aura range, target at ${ASSUMPTIONS.avgHealthPercent}% health on average, item held ${ASSUMPTIONS.minutesHeld} minutes |
| **Judgment:** incoming damage mix | ${ASSUMPTIONS.incoming.physical * 100}% physical, ${ASSUMPTIONS.incoming.magic * 100}% magic, ${ASSUMPTIONS.incoming.true * 100}% true |

All judgment values are plain fields of the scenario, so the UI can expose every one of them.

## Baseline gold

Median item costs: starter ${medianCost.starter}, basic ${medianCost.basic}, epic ${medianCost.epic}, legendary ${medianCost.legendary}, Boots ${medianCost.bootsTier1}, tier-2 boots ${medianCost.bootsTier2}.

\`baselineGold\` is the gold a champion has in **combat stats** at that stage: the items owned minus the move-speed part
of the boots (${moveSpeedGold.bootsTier1} g for Boots, ${moveSpeedGold.bootsTier2} g for tier-2 boots), because the loadout templates contain no move speed.

| Stage | Items owned | Gold | − move speed | baselineGold (rounded to 50) |
|---|---|---|---|---|
${Object.entries(budget).map(([s, b]) => `| ${s} | ${Object.entries(ASSUMPTIONS.itemsOwned[s]).filter(([, n]) => n > 0).map(([c, n]) => `${n} × ${c}`).join(', ')} | ${b.total} | ${b.moveSpeed} | **${b.baseline}** |`).join('\n')}

## Targets

Classes: squishy = primary tag Marksman, Mage, Assassin or Support; bruiser = Fighter; tank = Tank.

| Preset | Level | Champions | Base HP / armor / MR | Bought HP / armor / MR | **Target HP / armor / MR** | baselineGold |
|---|---|---|---|---|---|---|
${table.join('\n')}

"Bought" uses the loadout templates below (the squishy row is the average of its four archetypes weighted by the
number of champions in each; AD and AP variants are averaged).

## Loadout templates (share of baselineGold per stat)

These are also the standard loadouts the engine gives every champion (SPEC §6.1). The shares are rounded from the
gold composition of the matching legendary item pools (see \`docs/model.md\`, "Standard loadouts").

| Archetype | Template |
|---|---|
${(Object.keys(LOADOUT_TEMPLATES) as Archetype[]).map((a) => `| ${a} | ${tpl(a)} |`).join('\n')}
`;
fs.writeFileSync(path.join(ROOT, 'packages/engine/docs/scenarios.md'), md);
console.log(`scenarios.json: ${scenarios.length} presets; baselineGold ${Object.entries(budget).map(([s, b]) => `${s} ${b.baseline}`).join(', ')}`);
for (const s of scenarios) console.log(`  ${s.id.padEnd(14)} L${s.level}  HP ${s.target.maxHealth}  armor ${s.target.armor}  MR ${s.target.magicResist}  gold ${s.baselineGold}`);
