#!/usr/bin/env node
// Tooltip check for the damage calculator (docs/SPEC-damage.md §1, task 4): what the calculator shows for ONE cast of each ability
// part — base and ratios at rank 1 and at max rank, per hit where the part has `hits` — compared with the live League wiki templates
// (scripts/fetch-wiki.ts --out=wiki-live, fetched 2026-12-05; parsed as data only, never evaluated) for 20 champions.
//
//   npm run tooltip:check     (inside packages/kits)  -> writes tooltip-check.json; exit 1 on a mismatch without a verdict
//
// Verdicts per part:
//   match        the part's numbers at rank 1 and max rank equal a wiki leveling line (1% / 0.06 tolerance), per hit for `hits` parts
//   match-total  the part x hits equals a wiki total line (the per-hit line is missing from the wiki template)
//   modelled     no wiki line has these numbers, and the part says why (`blend`): the calculator flags it as a modelled number
//   MISMATCH     none of the above: needs a fix at the source or a hand verdict in tooltip-adjudication.json
// The example numbers ("lv1 r1" / "max") are what the calculator would print with no items against a 0 / 0 dummy: base stats of the
// champion at level 1 (rank 1) and at the level where the ability reaches max rank, AP 0, bonus AD 0.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAbility } from './wiki-lib.ts';
import type { WikiLine } from './wiki-lib.ts';
import type { ChampionKit, ChampionKitsFile, EffectPart } from '../src/types.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(here, '..');
const ROOT = path.resolve(PKG, '..', '..');
const LIVE = path.join(PKG, 'wiki-live');
export const CHAMPIONS = ['Annie', 'Karthus', 'Zed', 'Jinx', 'Garen', 'Darius', 'Ahri', 'Akali', 'Brand', 'Gragas', 'Lux', 'Ezreal', 'Veigar', 'Riven', 'Vi', 'Xerath', 'Malphite', 'Nami', 'Syndra', 'Kayle'];

// --kits=<file.json.gz or .json>: check another kits file (used once to count the mismatches of the kits before this round); no file written
const KITS_ARG = process.argv.find((a) => a.startsWith('--kits='))?.slice(7);
const kitsFile: ChampionKitsFile = KITS_ARG ? JSON.parse((KITS_ARG.endsWith('.gz') ? (await import('node:zlib')).gunzipSync(fs.readFileSync(KITS_ARG)) : fs.readFileSync(KITS_ARG)).toString('utf8')) : JSON.parse(fs.readFileSync(path.join(ROOT, 'data/generated/champion-kits.json'), 'utf8'));
const index: Record<string, { files: { slot: string; ability: string; file: string }[] }> = JSON.parse(fs.readFileSync(path.join(LIVE, 'index.json'), 'utf8'));
const adjPath = path.join(PKG, 'tooltip-adjudication.json');
const adjudication: Record<string, { verdict: string; why: string }> = fs.existsSync(adjPath) ? JSON.parse(fs.readFileSync(adjPath, 'utf8')).verdicts : {};

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.011 * Math.abs(b), 0.06);
const r2 = (x: number) => Math.round(x * 100) / 100;
interface Canon { base: number[]; ratios: Record<string, number[]> }
const exp = (c: number | number[], n: number) => (Array.isArray(c) ? c : Array(n).fill(c));
function canonPart(p: EffectPart, n: number, times = 1): Canon {
  const ratios: Record<string, number[]> = {};
  const put = (k: string, v: number[]) => { ratios[k] = ratios[k] ? ratios[k].map((x, i) => x + v[i]) : v; };
  for (const ra of p.ratios) {
    put(ra.stat, exp(ra.coeff, n).map((x) => x * 100 * times));
    for (const s of ra.coeffScaling ?? []) put(`per100:${s.stat}`, exp(s.coeff, n).map((x) => x * 10000 * times));
  }
  for (const k of Object.keys(ratios)) if (ratios[k].every((x) => Math.abs(x) < 1e-9)) delete ratios[k];
  return { base: p.base.map((x) => x * times), ratios };
}
function canonWiki(l: WikiLine, n: number): Canon | null {
  const ratios: Record<string, number[]> = {};
  for (const t of l.ratios) {
    if (!t.stat || t.coeff.length !== n) return null;
    ratios[t.stat] = ratios[t.stat] ? ratios[t.stat].map((x, i) => x + t.coeff[i]) : [...t.coeff];
  }
  return { base: l.base ?? Array(n).fill(0), ratios };
}
/** equal at rank 1 and at max rank (the two ranks the calculator check is about) */
function sameAtEnds(o: Canon, w: Canon, n: number): boolean {
  const ends = n > 1 ? [0, n - 1] : [0];
  const keys = new Set([...Object.keys(o.ratios), ...Object.keys(w.ratios)]);
  return ends.every((i) => near(o.base[i], w.base[i]) && [...keys].every((k) => near(o.ratios[k]?.[i] ?? 0, w.ratios[k]?.[i] ?? 0)));
}
const fmtEnds = (c: Canon, n: number) => {
  const end = (i: number) => [r2(c.base[i]), ...Object.entries(c.ratios).map(([k, v]) => `${r2(v[i])}% ${k}`)].join(' + ');
  return n > 1 ? `${end(0)} | ${end(n - 1)}` : end(0);
};
/** level at which a slot reaches rank k with the usual skill order (basic: max at 9, ultimate 6/11/16) */
const levelAtRank = (slot: string, k: number, n: number) => (slot === 'R' ? [6, 11, 16][k - 1] ?? 16 : n === 1 ? 1 : k === 1 ? 1 : Math.min(18, 2 * k - 1));
function example(kit: ChampionKit, p: EffectPart, idx: number, level: number): number {
  const g = (level - 1) * (0.7025 + 0.0175 * (level - 1));
  const baseAd = kit.base.attackDamage[0] + kit.base.attackDamage[1] * g;
  const hp = kit.base.health[0] + kit.base.health[1] * g;
  const stat: Record<string, number> = { ap: 0, ad: baseAd, baseAd, bonusAd: 0, maxHealth: hp, bonusHealth: 0, armor: kit.base.armor[0] + kit.base.armor[1] * g, bonusArmor: 0, mr: kit.base.magicResist[0] + kit.base.magicResist[1] * g, bonusMr: 0, maxMana: kit.base.mana[0] + kit.base.mana[1] * g, bonusMana: 0, lethality: 0, critChance: 0, attackSpeed: kit.base.attackSpeed, moveSpeed: kit.base.moveSpeed, targetMaxHealth: 0, targetCurrentHealth: 0, targetMissingHealth: 0 };
  let v = p.base[idx];
  for (const ra of p.ratios) v += (exp(ra.coeff, p.base.length)[idx] + (ra.coeffScaling ?? []).reduce((t, s) => t + exp(s.coeff, p.base.length)[idx] * (stat[s.stat] ?? 0), 0)) * (stat[ra.stat] ?? 0);
  return r2(v);
}

const rows: any[] = [];
const problems: string[] = [];
for (const id of CHAMPIONS) {
  const kit = kitsFile.kits.find((k) => k.id === id)!;
  for (const slot of ['Q', 'W', 'E', 'R'] as const) {
    const a = kit.abilities[slot];
    const n = a.maxRank;
    const files = (index[id]?.files ?? []).filter((f) => f.slot === slot);
    const lines = files.flatMap((f) => parseAbility(f.ability, fs.readFileSync(path.join(LIVE, f.file), 'utf8'), n).lines.map((l) => ({ l, canon: canonWiki(l, n) })));
    a.parts.forEach((p, i) => {
      const key = `${id}.${slot}[${i}]`;
      const hits = p.hits === undefined ? 1 : exp(p.hits, n)[0];
      const ours = canonPart(p, n);
      let verdict = '', wiki = '';
      const hit = lines.find((x) => x.canon && sameAtEnds(ours, x.canon, n));
      if (hit) { verdict = 'match'; wiki = `${hit.l.label}: ${fmtEnds(hit.canon!, n)}`; }
      else if (p.hits !== undefined) {
        const tot = lines.find((x) => x.canon && sameAtEnds(canonPart(p, n, hits), x.canon, n));
        if (tot) { verdict = 'match-total'; wiki = `${tot.l.label}: ${fmtEnds(tot.canon!, n)} (= ${hits} hits)`; }
      }
      if (!verdict && p.blend) verdict = 'modelled';
      const adj = adjudication[key];
      if (!verdict) verdict = adj ? adj.verdict : 'MISMATCH';
      if (verdict === 'MISMATCH') problems.push(`${key} ${p.label}: ${fmtEnds(ours, n)}`);
      const lvMax = levelAtRank(slot, n, n);
      rows.push({
        key, ability: a.name, label: p.label, kind: p.kind, damageType: p.damageType ?? null,
        ours: fmtEnds(ours, n), hits: p.hits ?? null, variantOf: p.variantOf ?? null, blend: p.blend ?? null,
        calculator: { rank1Level1: example(kit, p, 0, slot === 'R' ? 6 : 1), maxRank: example(kit, p, n - 1, lvMax), maxRankLevel: lvMax },
        verdict, wiki: wiki || null, ...(adj ? { adjudication: adj } : {}),
      });
    });
  }
}
const count = (v: string) => rows.filter((r) => r.verdict === v).length;
const out = {
  meta: {
    generatedAt: new Date().toISOString(), patch: kitsFile.meta.patch, kitsGeneratedAt: kitsFile.meta.generatedAt,
    source: 'https://wiki.leagueoflegends.com/en-us/Template:Data_<Champion>/<Ability>, fetched 2026-12-05 into packages/kits/wiki-live (identical to wiki-cache of 2026-12-04 for these 20 champions)',
    champions: CHAMPIONS, parts: rows.length,
    counts: { match: count('match'), matchTotal: count('match-total'), modelled: count('modelled'), adjudicated: rows.filter((r) => r.adjudication).length, mismatch: problems.length },
  },
  rows,
};
if (!KITS_ARG) fs.writeFileSync(path.join(PKG, 'tooltip-check.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`tooltip check: ${CHAMPIONS.length} champions, ${rows.length} parts — ${JSON.stringify(out.meta.counts)}`);
for (const p of problems) console.error('MISMATCH ' + p);
if (problems.length) process.exit(1);
