#!/usr/bin/env node
// Validation of data/generated/runes.json and rune-pages.json (docs/SPEC-runes.md §1). Exit code 1 on any error.
//   npm run validate
// Also reads the Riot match fixtures (data/fixtures/riot, read only): every participant page is parsed, checked for legality
// against the 16.23 trees (older games may hold runes that changed since: reported, not an error) and every var1..3 value is
// checked against what endOfGameStats says the rune reports.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { RunesFile, RunePagesFile, RuneRecord } from '../src/types.ts';
import { pageProblems } from '../src/legality.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..', '..', '..');
const file: RunesFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/generated/runes.json'), 'utf8'));
const pages: RunePagesFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/generated/rune-pages.json'), 'utf8'));
const dd = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/raw/ddragon/championFull.json'), 'utf8')).data;
const errors: string[] = [], notes: string[] = [];
const err = (m: string) => errors.push(m);
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const KNOWN_STATS = new Set(['ap', 'bonusAp', 'ad', 'bonusAd', 'baseAd', 'maxHealth', 'bonusHealth', 'armor', 'bonusArmor', 'mr', 'bonusMr', 'bonusAttackSpeed', 'lethality', 'healShieldPower']);
const MEANINGS = new Set(['damage', 'healing', 'shielding', 'mitigated', 'gold', 'time', 'stacks', 'other']);
const TREES = ['Precision', 'Domination', 'Sorcery', 'Resolve', 'Inspiration'];

if (file.meta.patch !== '16.23.1') err('meta.patch must be 16.23.1');
// ---- trees and rows
if (file.trees.map((t) => t.name).join() !== TREES.join()) err(`trees must be ${TREES.join(', ')}`);
const byId = new Map<number, RuneRecord>();
for (const r of file.runes) { if (byId.has(r.id)) err(`duplicate rune ${r.id}`); byId.set(r.id, r); }
for (const t of file.trees) {
  if (t.rows.length !== 4) err(`${t.name}: 4 rows expected`);
  if (!fs.existsSync(path.join(ROOT, 'apps/web/public/img/rune', t.icon))) err(`${t.name}: icon ${t.icon} missing`);
  t.rows.forEach((row, i) => {
    if (row.length < 3) err(`${t.name} row ${i}: fewer than 3 choices`);
    for (const id of row) { const r = byId.get(id); if (!r) err(`${t.name} row ${i}: rune ${id} missing`); else if (r.treeId !== t.id || r.row !== i || r.tree !== t.name) err(`${id} ${r.name}: tree/row ${r.tree}/${r.row} does not match ${t.name} row ${i}`); }
  });
}
if (file.shardRows.length !== 3) err('three shard rows expected');
file.shardRows.forEach((row, i) => row.forEach((id) => { const r = byId.get(id); if (!r || r.tree !== 'Shards' || !r.shardRows?.includes(i)) err(`shard row ${i}: ${id} is not a shard of that row`); }));
const inTrees = new Set(file.trees.flatMap((t) => t.rows.flat())), inShards = new Set(file.shardRows.flat());
for (const r of file.runes) if (!inTrees.has(r.id) && !inShards.has(r.id)) err(`${r.id} ${r.name}: in no tree row and no shard row`);
// ---- records
const textHash = (r: RuneRecord) => createHash('sha256').update(JSON.stringify([r.name, 'rune', r.text.replace(/\s+/g, ' ').trim()])).digest('hex').slice(0, 12);
for (const r of file.runes) {
  const w = `${r.id} ${r.name}`;
  if (!r.name || !r.key) err(`${w}: name / key`);
  if (!fs.existsSync(path.join(ROOT, 'apps/web/public/img/rune', r.icon))) err(`${w}: icon ${r.icon} missing`);
  if (!r.text || /@|\{\{|%i:|<[a-z/]/i.test(r.text)) err(`${w}: text has raw tokens or markup: ${r.text.slice(0, 120)}`);
  if (!r.rawText) err(`${w}: rawText`);
  if (r.textHash !== textHash(r)) err(`${w}: textHash`);
  if (!r.values.length && r.tree !== 'Shards') notes.push(`${w}: no values`);
  const keys = new Set<string>();
  for (const v of r.values) {
    if (keys.has(v.key)) err(`${w}: duplicate value key ${v.key}`);
    keys.add(v.key);
    if (v.kind === 'constant') { if (!num(v.value)) err(`${w}.${v.key}: constant not finite`); }
    else {
      if (!Array.isArray(v.perLevel) || v.perLevel.length !== 18 || !v.perLevel.every(num)) err(`${w}.${v.key}: perLevel must be 18 numbers`);
      for (const ra of [...v.ratios, ...(v.ranged?.ratios ?? [])]) {
        if (!(num(ra.coeff) || (Array.isArray(ra.coeff) && ra.coeff.length === 18 && ra.coeff.every(num)))) err(`${w}.${v.key}: ratio coeff`);
        if (!KNOWN_STATS.has(ra.stat) && !(v.opaque ?? []).some((o) => o.includes(ra.stat))) err(`${w}.${v.key}: unknown ratio stat ${ra.stat} without an opaque note`);
      }
      if (v.ranged && (v.ranged.perLevel.length !== 18 || !v.ranged.perLevel.every(num))) err(`${w}.${v.key}: ranged perLevel`);
      if (!v.display || /NaN|undefined/.test(v.display)) err(`${w}.${v.key}: display`);
    }
  }
  if (r.cooldown !== undefined) { const cd = Array.isArray(r.cooldown) ? r.cooldown : [r.cooldown]; if (!cd.every((x) => num(x) && x > 0) || (Array.isArray(r.cooldown) && r.cooldown.length !== 18)) err(`${w}: cooldown`); }
  const vars = new Set<number>();
  for (const e of r.endOfGameStats ?? []) {
    if (![1, 2, 3].includes(e.var) || vars.has(e.var)) err(`${w}: endOfGameStats var ${e.var}`);
    vars.add(e.var);
    if (!e.label || /@|\{\{/.test(e.label)) err(`${w}: endOfGameStats label "${e.label}"`);
    if (e.meaning && !MEANINGS.has(e.meaning)) err(`${w}: endOfGameStats meaning ${e.meaning}`);
  }
  if (r.tree === 'Shards' ? r.treeId !== 5000 : r.row === 0 && !file.trees.find((t) => t.id === r.treeId)?.rows[0].includes(r.id)) err(`${w}: tree id / keystone row`);
}
const c = file.meta.counts;
if (c.runes !== file.runes.filter((r) => r.tree !== 'Shards').length || c.shards !== file.runes.filter((r) => r.tree === 'Shards').length) err('meta.counts');
// ---- default pages
for (const id of Object.keys(dd)) if (!pages[id]) err(`rune-pages: no page for ${id}`);
for (const [id, p] of Object.entries(pages)) {
  if (!dd[id]) err(`rune-pages: ${id} is not a champion`);
  for (const pr of pageProblems(p, file)) err(`rune-pages ${id}: ${pr}`);
  for (const [i, a] of (p.alternatives ?? []).entries()) for (const pr of pageProblems(a, file)) err(`rune-pages ${id} alternative ${i}: ${pr}`);
  if (!p.source || !p.position) err(`rune-pages ${id}: source / position`);
}
// ---- match fixtures (read only)
const FIX = path.join(ROOT, 'data/fixtures/riot');
let parsed = 0, varChecks = 0;
for (const f of fs.existsSync(FIX) ? fs.readdirSync(FIX).filter((x) => x.endsWith('.match.json')) : []) {
  const m = JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
  for (const pa of m.info.participants) {
    const st = pa.perks.styles;
    const page = { primaryStyle: st[0].style, subStyle: st[1].style, perks: [...st[0].selections, ...st[1].selections].map((s: any) => s.perk), shards: [pa.perks.statPerks.offense, pa.perks.statPerks.flex, pa.perks.statPerks.defense] };
    parsed++;
    const pr = pageProblems(page, file);
    if (pr.length) notes.push(`fixture ${f} ${pa.championName} (${m.info.gameVersion}): page not legal on 16.23: ${pr.join('; ')}`);
    for (const s of [...st[0].selections, ...st[1].selections]) {
      const r = byId.get(s.perk);
      if (!r) continue;
      const declared = new Set((r.endOfGameStats ?? []).map((e) => e.var));
      for (const n of [1, 2, 3] as const) {
        const v = s[`var${n}`];
        varChecks++;
        if (!num(v) || v < 0) err(`fixture ${f}: ${r.name} var${n} = ${v}`);
        if (v !== 0 && !declared.has(n)) notes.push(`fixture ${f} ${pa.championName}: ${r.name} var${n} = ${v} but endOfGameStats does not declare var${n}`);
      }
    }
  }
}
for (const n of notes) console.log('note: ' + n);
if (errors.length) { for (const e of errors) console.error('ERROR: ' + e); console.error(`\nvalidation FAILED: ${errors.length} error(s)`); process.exit(1); }
console.log(`validation OK: ${file.runes.length} records (${c.runes} runes, ${c.shards} shards), ${file.trees.length} trees, ${Object.keys(pages).length} default pages; fixtures: ${parsed} pages, ${varChecks} var values; ${notes.length} note(s)`);
