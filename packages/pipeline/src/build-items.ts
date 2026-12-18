// Item pipeline, step 1: research inventory (bin + string table, see scripts/recon/build-sr-items.mjs)
// -> data/generated/items.json (ItemRecord[] per SPEC §8).
//
//   node packages/pipeline/src/build-items.ts
//
// Everything read here is treated as data: JSON.parse only, nothing is executed.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { P, PATCH } from './paths.ts';
import { isStatKey } from '../../engine/src/stat-keys.ts';
import type { ItemRecord, ItemPassiveRecord, ItemsFile, ItemClass, ItemLimit } from '../../engine/src/types.ts';
import type { StatKey } from '../../engine/src/stat-keys.ts';
import { LIMIT_LABELS } from '../../engine/src/engine.ts';

interface SrPassive { name: string; unique: boolean | null; kind: 'passive' | 'active'; text: string;
  cooldown: null | { seconds?: number | { level1: number; level18: number }; maxCharges?: number } }
interface SrItem {
  id: number; name: string; class: string; bootsTier?: number; purchasable: boolean; availability: string;
  cost: { total: number; combine: number; sell: number };
  buildsFrom: number[]; buildsInto: number[]; stats: Record<string, number>; tags: string[];
  limits: ItemLimit[]; rules?: string[]; requires?: Record<string, unknown>; plaintext?: string;
  transformsFrom?: number | number[]; transformsInto?: number[];
  passives: SrPassive[]; icon: { ddragon: string };
}

/**
 * Data Dragon taglines (`plaintext`) that belong to another item: Riot reused the item id and left the old tagline in
 * item.json. Found by the duplicate scan below (the same tagline on two unrelated items) and checked by hand against
 * the item's stats and passives. The pipeline drops them; a new unrelated duplicate is reported for review.
 */
const PLAINTEXT_WRONG: Record<number, string> = {
  3008: 'Gluttonous Greaves carries Manamune\'s tagline',
  3073: 'Experimental Hexplate carries Tear of the Goddess\'s tagline',
  3118: 'Malignance carries Knight\'s Vow\'s tagline',
  3173: 'Chainlaced Crushers carries Ionian Boots of Lucidity\'s tagline',
};
/** Duplicated taglines that are correct on every item that carries them (same effect family). */
const PLAINTEXT_SHARED_OK: ReadonlySet<string> = new Set([
  'Activate to become invincible but unable to take actions', 'Grants a bonus to next attack after spell cast', 'Periodically blocks enemy abilities',
  'Increases magic damage', 'Periodically place a Stealth Ward', "Kalista's spear that binds an Oathsworn Ally.",
]);

const STAT_WORDS: Record<string, string> = {
  'abilityPower:total': 'AP', 'attackDamage:total': 'AD', 'attackDamage:base': 'base AD', 'attackDamage:bonus': 'bonus AD',
  'maxHealth:total': 'maximum health', 'maxHealth:bonus': 'bonus health', 'resource(mana):total': 'maximum mana', 'resource(mana):bonus': 'bonus mana',
  'armor:bonus': 'bonus armor', 'armor:total': 'armor', 'magicResist:bonus': 'bonus magic resist', 'magicResist:total': 'magic resist',
  'lethality:total': 'Lethality', 'critChance:total': 'critical strike chance',
};
const PER_POINT: ReadonlySet<string> = new Set(['lethality:total']);
const num = (x: number) => String(Math.round(x * 1000) / 1000);

/**
 * Passive text in player language: "60 + 0.05 x abilityPower:total" → "60 + 5% AP", "0.6 x maxHealth:bonus" →
 * "60% bonus health", "1.5 x lethality:total" → "1.5 per Lethality", "0.005 x resource(mana):bonus%" → "0.5% per 100
 * bonus mana". Tokens it does not know are left alone (and reported by data:validate).
 */
export function playerText(raw: string): string {
  const token = '([a-zA-Z]+(?:\\([a-z]+\\))?:[a-z]+)';
  let t = raw;
  // "15% + 0.005% x resource(mana):bonus" → "15% + 0.5% per 100 bonus mana"
  t = t.replace(new RegExp(`(\\d[\\d.]*)% x ${token}`, 'g'), (m, n: string, k: string) => {
    const w = STAT_WORDS[k]; if (!w) return m;
    return PER_POINT.has(k) ? `${num(Number(n))}% per ${w}` : `${num(Number(n) * 100)}% per 100 ${w}`;
  });
  // "10 + 0.25 x lethality:total%" → "10% + 0.25% per Lethality";  "0.005 x resource(mana):bonus%" → "0.5% per 100 bonus mana"
  t = t.replace(new RegExp(`(?:(\\d[\\d.]*) \\+ )?(\\d[\\d.]*) x ${token}%`, 'g'), (m, flat: string | undefined, n: string, k: string) => {
    const w = STAT_WORDS[k]; if (!w) return m;
    const part = PER_POINT.has(k) ? `${num(Number(n))}% per ${w}` : `${num(Number(n) * 100)}% per 100 ${w}`;
    return flat !== undefined ? `${flat}% + ${part}` : part;
  });
  // "0.05 x abilityPower:total" → "5% AP";  "50 x critChance:total" → "0.5 per 1% critical strike chance";  "1.5 x lethality:total" → "1.5 per Lethality"
  t = t.replace(new RegExp(`(\\d[\\d.]*) x ${token}`, 'g'), (m, n: string, k: string) => {
    const w = STAT_WORDS[k]; if (!w) return m;
    if (k === 'critChance:total') return `${num(Number(n) / 100)} per 1% ${w}`;
    if (PER_POINT.has(k)) return `${num(Number(n))} per ${w}`;
    return `${num(Number(n) * 100)}% ${w}`;
  });
  return t;
}

const CLASSES: ReadonlySet<string> = new Set(['legendary', 'epic', 'basic', 'boots', 'starter', 'support-quest', 'consumable', 'trinket', 'champion-specific']);

/** Stable hash of an item's passive texts: sha256 over (name, kind, text) of every passive in order, first 12 hex chars. */
export function textHashOf(passives: { name: string; kind: string; text: string }[]): string {
  const canonical = JSON.stringify(passives.map((p) => [p.name, p.kind, p.text.replace(/\s+/g, ' ').trim()]));
  return createHash('sha256').update(canonical).digest('hex').slice(0, 12);
}

export function buildItems(): { file: ItemsFile; problems: string[] } {
  const src = JSON.parse(fs.readFileSync(P.srItems, 'utf8')) as { meta: { patch: Record<string, string> }; items: SrItem[] };
  const problems: string[] = [];
  const ids = new Set(src.items.map((i) => i.id));

  const items: ItemRecord[] = src.items.map((it) => {
    if (!CLASSES.has(it.class)) problems.push(`${it.id} ${it.name}: unknown class "${it.class}"`);
    const stats: Partial<Record<StatKey, number>> = {};
    for (const [k, v] of Object.entries(it.stats)) {
      if (!isStatKey(k)) { problems.push(`${it.id} ${it.name}: unknown stat key "${k}"`); (stats as Record<string, number>)[k] = v; continue; }
      if (typeof v !== 'number' || !Number.isFinite(v)) { problems.push(`${it.id} ${it.name}: stat ${k} is not a finite number`); continue; }
      stats[k] = v;
    }
    const passives: ItemPassiveRecord[] = it.passives.map((p, index) => {
      const shown = playerText(p.text);
      const rec: ItemPassiveRecord = { ref: `${it.id}#${index}`, name: p.name, kind: p.kind, text: shown, unique: p.unique === true, textHash: textHashOf([p]) };
      if (shown !== p.text) rec.rawText = p.text;
      if (/[a-zA-Z)]:[a-z]+\b/.test(shown.replace(/https?:\S+/g, ''))) problems.push(`${it.id} ${it.name}: passive "${p.name}" still shows a raw formula token after rewriting: ${shown.slice(0, 120)}`);
      const cd = p.cooldown?.seconds;
      if (typeof cd === 'number') rec.cooldown = cd;
      else if (cd && typeof cd === 'object') { rec.cooldown = cd.level1; rec.cooldownByLevel = { level1: cd.level1, level18: cd.level18 }; }
      return rec;
    });
    const transformOf = it.availability === 'transform'
      ? (Array.isArray(it.transformsFrom) ? it.transformsFrom[0] : it.transformsFrom)
      : undefined;
    if (it.availability === 'transform' && (transformOf === undefined || !ids.has(transformOf))) {
      problems.push(`${it.id} ${it.name}: transform-only item without a known source item`);
    }
    const rec: ItemRecord = {
      id: it.id,
      name: it.name,
      class: it.class as ItemClass,
      cost: { total: it.cost.total, combine: it.cost.combine, sell: it.cost.sell },
      purchasable: it.purchasable,
      availability: it.availability,
      stats,
      tags: it.tags ?? [],
      buildsFrom: (it.buildsFrom ?? []).filter((x) => ids.has(x)),
      buildsInto: (it.buildsInto ?? []).filter((x) => ids.has(x)),
      limits: (it.limits ?? []).map((l) => ({ group: l.group, maxOwnable: l.maxOwnable, ...(l.sharedWith ? { sharedWith: l.sharedWith } : {}),
        ...(LIMIT_LABELS[l.group] ? { label: LIMIT_LABELS[l.group] } : {}) })),
      rankable: true,
      icon: `${it.id}.png`,
      passives,
      textHash: textHashOf(it.passives),
    };
    if (transformOf !== undefined) rec.transformOf = transformOf;
    if (it.transformsInto?.length) rec.transformsInto = it.transformsInto;
    if (it.bootsTier !== undefined) rec.bootsTier = it.bootsTier;
    if (it.requires) rec.requires = it.requires;
    if (it.rules?.length) rec.rules = it.rules;
    if (it.plaintext && !PLAINTEXT_WRONG[it.id]) rec.plaintext = it.plaintext;
    return rec;
  });
  items.sort((a, b) => a.id - b.id);

  // Taglines: the same tagline on two items that are not in one build chain means Data Dragon kept the tagline of an
  // item whose id was reused. Known cases are dropped above (PLAINTEXT_WRONG); anything new is reported.
  {
    const byText = new Map<string, ItemRecord[]>();
    for (const it of items) if (it.plaintext) byText.set(it.plaintext, [...(byText.get(it.plaintext) ?? []), it]);
    const related = (a: ItemRecord, b: ItemRecord) => a.buildsFrom.includes(b.id) || b.buildsFrom.includes(a.id) || a.transformOf === b.id || b.transformOf === a.id || a.freeUpgradeOf === b.id || b.freeUpgradeOf === a.id;
    for (const [text, list] of byText) {
      if (list.length < 2 || PLAINTEXT_SHARED_OK.has(text)) continue;
      if (list.every((a) => list.some((b) => a !== b && related(a, b)))) continue;
      problems.push(`tagline "${text}" is on unrelated items ${list.map((i) => `${i.id} ${i.name}`).join(', ')}: one of them is a leftover in Data Dragon (add it to PLAINTEXT_WRONG or PLAINTEXT_SHARED_OK)`);
    }
  }

  // Free upgrades, transforms and free items: their listed cost is not a shop price for what they do, so the UI must
  // not rank them next to shop purchases. `freeUpgradeOf` = the item this one is a free upgrade of (combine cost 0,
  // gated by a quest); the cost shown is what was paid for the first item of the chain.
  const byId = new Map(items.map((i) => [i.id, i]));
  const rootOf = (i: ItemRecord): ItemRecord => { let cur = i; for (let n = 0; n < 6; n++) { const up = cur.freeUpgradeOf ?? cur.transformOf; const next = up !== undefined ? byId.get(up) : undefined; if (!next) break; cur = next; } return cur; };
  for (const it of items) {
    const src = byId.get(it.buildsFrom[0] ?? -1);
    const freeBootsUpgrade = it.class === 'boots' && it.bootsTier === 3 && it.cost.combine === 0 && it.buildsFrom.length === 1 && src !== undefined && src.cost.total === it.cost.total;
    const freeQuestUpgrade = it.class === 'support-quest' && ((it.transformOf !== undefined) || (it.cost.combine === 0 && it.buildsFrom.length === 1 && src !== undefined && src.cost.total === it.cost.total));
    if (freeBootsUpgrade || freeQuestUpgrade) it.freeUpgradeOf = it.transformOf ?? it.buildsFrom[0];
  }
  for (const it of items) {
    if (it.freeUpgradeOf !== undefined) {
      const root = rootOf(it), from = byId.get(it.freeUpgradeOf)!;
      it.rankable = false;
      it.costNote = it.class === 'boots'
        ? `Free upgrade of ${from.name} (unlocked by a quest): the ${it.cost.total} g shown is the price of ${from.name}. Not comparable with shop purchases.`
        : `Free quest upgrade of ${from.name}: the ${it.cost.total} g shown is the price of ${root.name}, the only item of the chain that is bought. Not comparable with shop purchases.`;
    } else if (it.transformOf !== undefined) {
      const from = byId.get(it.transformOf)!;
      it.rankable = false;
      it.costNote = `Cannot be bought: ${from.name} transforms into it. The ${it.cost.total} g shown is the price of ${from.name}, so the efficiency is not a shop comparison.`;
    } else if (it.cost.total === 0) {
      it.rankable = false;
      it.costNote = 'Costs nothing: efficiency is not applicable.';
    }
  }

  // Cross-check total cost against the official Data Dragon export when the raw snapshot is present.
  if (fs.existsSync(P.ddragonItems)) {
    const dd = JSON.parse(fs.readFileSync(P.ddragonItems, 'utf8')) as { version: string; data: Record<string, { gold: { total: number }; name: string }> };
    if (dd.version !== PATCH) problems.push(`Data Dragon item.json is ${dd.version}, pipeline is pinned to ${PATCH}`);
    for (const it of items) {
      const d = dd.data[String(it.id)];
      if (!d) { problems.push(`${it.id} ${it.name}: not in Data Dragon item.json`); continue; }
      if (d.gold.total !== it.cost.total) problems.push(`${it.id} ${it.name}: cost ${it.cost.total} differs from Data Dragon ${d.gold.total}`);
    }
  }

  const counts: Record<string, number> = { items: items.length, transformOnly: items.filter((i) => i.transformOf !== undefined).length,
    withPassives: items.filter((i) => i.passives.length > 0).length, passives: items.reduce((s, i) => s + i.passives.length, 0) };
  for (const it of items) counts[`class:${it.class}`] = (counts[`class:${it.class}`] ?? 0) + 1;

  return {
    file: {
      meta: { patch: PATCH, generatedAt: new Date().toISOString(),
        source: `data/research/sr-items.json (CommunityDragon bins + string table ${src.meta.patch.cdragon}; cost cross-checked against Data Dragon ${src.meta.patch.ddragon})`, counts },
      items,
    },
    problems,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { file, problems } = buildItems();
  fs.mkdirSync(path.dirname(P.itemsOut), { recursive: true });
  // Keep generatedAt stable when nothing else changed, so re-running the pipeline produces no diff.
  if (fs.existsSync(P.itemsOut)) {
    try {
      const prev = JSON.parse(fs.readFileSync(P.itemsOut, 'utf8')) as ItemsFile;
      if (JSON.stringify(prev.items) === JSON.stringify(file.items) && prev.meta.source === file.meta.source) file.meta.generatedAt = prev.meta.generatedAt;
    } catch { /* rewrite */ }
  }
  fs.writeFileSync(P.itemsOut, JSON.stringify(file, null, 1) + '\n');
  console.log(`items.json: ${file.items.length} items, ${file.meta.counts.passives} passives on ${file.meta.counts.withPassives} items, ${file.meta.counts.transformOnly} transform-only`);
  if (problems.length) {
    console.error(`\n${problems.length} problem(s):`);
    for (const p of problems) console.error('  - ' + p);
    process.exit(1);
  }
}
