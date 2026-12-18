#!/usr/bin/env node
// Independent sanity check of the numbers extracted for item passives: every
// number we derived from the game bin (constants, flat parts, ratios) is looked
// up in the wiki's hand-written description of the same passive.
//
//   node scripts/recon/crosscheck-passive-numbers.mjs
import path from 'node:path';
import { RESEARCH, readJson, writeJson, r } from './lib/util.mjs';

const sr = readJson(path.join(RESEARCH, 'sr-items.json'));
const numsIn = (s) => (String(s).replace(/(\d),(\d{3})/g, '$1$2').match(/\d+(?:\.\d+)?/g) || []).map(Number);
const has = (set, x) => set.some((y) => Math.abs(y - x) <= Math.max(0.011, Math.abs(x) * 0.004));

function ourNumbers(values) {
  const out = [];
  const lv = (x) => (typeof x === 'number' ? [x] : x && typeof x === 'object' ? [x.level1, x.level18] : []);
  const walk = (v) => {
    if (!v) return;
    if (v.kind === 'constant') out.push({ key: v.key, n: v.value });
    if (v.kind === 'calculation') {
      for (const part of [v, v.ranged].filter(Boolean)) {
        for (const x of lv(part.flat)) if (x) out.push({ key: v.key, n: x });
        for (const ra of part.ratios || []) for (const x of lv(ra.coefficient)) if (x) out.push({ key: `${v.key}~${ra.per}`, n: x, ratio: true });
      }
    }
    if (v.kind === 'meleeRangedSplit') [...(v.melee || []), ...(v.ranged || [])].forEach(walk);
  };
  (values || []).forEach(walk);
  return out;
}

const rows = [];
let total = 0,
  found = 0;
for (const item of sr.items)
  for (const p of item.passives) {
    if (!p.wikiText) continue;
    // the wiki keeps cooldowns in a separate field; our cooldown object carries it when the tooltip has none
    const wikiNums = [...numsIn(p.wikiText), ...numsIn(p.wikiCooldown ?? '')];
    const ours = ourNumbers(p.values).filter((x) => x.n !== 0);
    if (!ours.length) continue;
    const missing = [];
    for (const o of ours) {
      total++;
      // ratios are stored as fractions (0.4) while the wiki prints percent (40%)
      const ok = has(wikiNums, o.n) || has(wikiNums, o.n * 100) || (o.ratio && has(wikiNums, o.n * 100)) || has(wikiNums, o.n / 100);
      if (ok) found++;
      else missing.push({ key: o.key, value: r(o.n) });
    }
    rows.push({ itemId: item.id, item: item.name, passive: p.name, numbers: ours.length, notFoundInWikiText: missing, ourText: p.text, wikiText: p.wikiText });
  }
const withMissing = rows.filter((x) => x.notFoundInWikiText.length);
const out = {
  meta: {
    generatedBy: 'scripts/recon/crosscheck-passive-numbers.mjs',
    generatedAt: new Date().toISOString(),
    note: 'A number "not found" is not necessarily wrong: the wiki often omits internal durations, expresses values per tick instead of per second, or pre-multiplies stacks. Read the two texts side by side.',
    passivesCompared: rows.length,
    numbersCompared: total,
    numbersFoundInWikiText: found,
    passivesFullyConfirmed: rows.length - withMissing.length,
    passivesWithUnconfirmedNumbers: withMissing.length,
  },
  unconfirmed: withMissing,
};
writeJson(path.join(RESEARCH, 'passive-number-crosscheck.json'), out);
console.log(JSON.stringify(out.meta, null, 1));
for (const x of withMissing) console.log(`${x.itemId} ${x.item} | ${x.passive} | missing ${JSON.stringify(x.notFoundInWikiText)}\n    ours: ${x.ourText.replace(/\n/g, ' ').slice(0, 230)}\n    wiki: ${x.wikiText.replace(/\n/g, ' ').slice(0, 260)}`);
