#!/usr/bin/env node
// Spot check of 20 runes' numbers against the live League wiki (Template:Rune data <name>, cached by scripts/fetch-wiki.ts).
// The wikitext is DATA: numbers are read with regular expressions and a tiny arithmetic parser (numbers, x, + - * / and
// parentheses); nothing is evaluated as code.
//
//   npm run wiki:check     -> writes packages/runes/wiki-check.json; exit 1 on a difference that RESEARCH.md does not explain
//
// Level formulas on the wiki: {{pp|EXPR|1 to 20 by 1}} / {{pp|EXPR for 20}} with x = champion level, {{pp|A to B}} (linear
// level 1 -> 18), {{pp|A; then +B*x for N; ...}} (piecewise: +B per level for N levels), {{adaptive|EXPR|20}}.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RunesFile, RuneRecord, CalculationValue } from '../src/types.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(here, '..');
const ROOT = path.resolve(PKG, '..', '..');
const file: RunesFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/generated/runes.json'), 'utf8'));
/** wikitext with link-like templates flattened ({{tip|shield}} -> shield, {{tip|a|b}} -> b) and bold marks removed; formula templates stay */
function flat(t: string): string {
  let s = t.replace(/'''?/g, '');
  for (let i = 0; i < 6; i++) s = s.replace(/\{\{(?:tip|sti|ii|ai|cai|fd|g|ui)\|([^{}|]*)(?:\|([^{}|=]*))?(?:\|[^{}]*)?\}\}/g, (_m, a: string, b?: string) => (b && b.trim() ? b : a));
  return s;
}
const wiki = (id: number) => flat(fs.readFileSync(path.join(PKG, 'wiki-cache', `${id}.wikitext`), 'utf8'));

function arith(text: string, x: number): number {
  let p = 0;
  const t = text.replace(/\s+/g, '');
  const atom = (): number => {
    if (t[p] === '(') { p++; const v = sum(); p++; return v; }
    if (t[p] === '-') { p++; return -atom(); }
    if (t[p] === 'x') { p++; return x; }
    const m = /^\d+(?:\.\d+)?/.exec(t.slice(p));
    if (!m) throw new Error(`arith: ${text}`);
    p += m[0].length; return Number(m[0]);
  };
  const prod = (): number => { let v = atom(); for (;;) { if (t[p] === '*') { p++; v *= atom(); } else if (t[p] === '/') { p++; v /= atom(); } else return v; } };
  const sum = (): number => { let v = prod(); for (;;) { if (t[p] === '+') { p++; v += prod(); } else if (t[p] === '-') { p++; v -= prod(); } else return v; } };
  const v = sum();
  if (p !== t.length) throw new Error(`arith trailing: ${text}`);
  return v;
}
/** value of the first {{pp|...}} / {{adaptive|...}} level formula after `anchor` (or the first one) at levels 1..18 */
function levelFormula(src: string, anchor?: RegExp, ranged = false): number[] {
  const from = anchor ? src.search(anchor) : 0;
  if (from < 0) throw new Error(`anchor ${anchor} not found`);
  // {{pp|F|...}}, {{adaptive|F|...}}, {{rd|MELEE|RANGED|pp=true}}
  const m = /\{\{(pp|adaptive|rd)\|([^|{}]+)(?:\|([^|{}]+))?/.exec(src.slice(from));
  if (!m) throw new Error('no level formula');
  if (ranged && m[1] !== 'rd') throw new Error('no ranged formula');
  const f = (ranged ? m[3] : m[2]).trim().replace(/\s+for\s+\d+$/, '');
  const lv = Array.from({ length: 18 }, (_, i) => i + 1);
  const to = /^([\d.]+)\s+to\s+([\d.]+)$/.exec(f);
  if (to) return lv.map((l) => Number(to[1]) + ((Number(to[2]) - Number(to[1])) * (l - 1)) / 17);
  if (f.includes(';')) {
    const segs = f.split(';').map((s) => s.trim());
    const v = arith(segs[0], 0);
    const per: number[] = [];
    for (const s of segs.slice(1)) { const mm = /^then\s*\+\s*([\d.*]+?)\*x(?:\s+for\s+(\d+))?$/.exec(s); if (!mm) break; for (let k = 0; k < (mm[2] ? Number(mm[2]) : 18); k++) per.push(arith(mm[1], 0)); }
    return lv.map((l) => { let x = v; for (let k = 0; k < l - 1; k++) x += per[k] ?? 0; return x; });
  }
  const expr = f.replace(/\s+for\s+\d+$/, '');
  return lv.map((l) => arith(expr, l));
}
/** "(+ 10% bonus AD)" style ratio on the wiki after `anchor`, as a fraction */
function wikiRatio(src: string, what: RegExp, anchor?: RegExp): number {
  const s = anchor ? src.slice(Math.max(0, src.search(anchor))) : src;
  const m = new RegExp(`\\(\\+\\s*(?:\\{\\{ap\\|)?([\\d.]+)(?:\\}\\})?%\\s*(?:of your )?${what.source}`).exec(s.replace(/'''/g, '').replace(/\{\{as\|/g, ''));
  if (!m) throw new Error(`ratio ${what} not found`);
  return Number(m[1]) / 100;
}
const field = (src: string, name: string) => { const m = new RegExp(`\\|\\s*${name}\\s*=\\s*([^\\n]*)`).exec(src); return m ? m[1].trim() : ''; };
/** the cooldown field as a number ({{tt|6|explanation}} -> 6) */
const cd = (w: string) => parseFloat(field(w, 'cooldown').replace(/\{\{tt\|([^|{}]*)\|[^{}]*\}\}/, '$1'));
const calc = (r: RuneRecord, key: string) => { const v = r.values.find((x) => x.key === key); if (!v || v.kind !== 'calculation') throw new Error(`${r.name}: calculation ${key}`); return v as CalculationValue; };
const cst = (r: RuneRecord, key: string) => { const v = r.values.find((x) => x.key === key); if (!v || v.kind !== 'constant') throw new Error(`${r.name}: constant ${key}`); return v.value; };
const ratio = (v: CalculationValue, stat: string) => { const ra = v.ratios.find((x) => x.stat === stat); return ra ? (Array.isArray(ra.coeff) ? ra.coeff[0] : ra.coeff) : 0; };

type Check = { what: string; ours: number | number[]; wiki: number | number[] };
const CHECKS: Record<number, (r: RuneRecord, w: string) => Check[]> = {
  8112: (r, w) => [{ what: 'damage by level', ours: calc(r, 'TotalDamage').perLevel, wiki: levelFormula(w) }, { what: 'bonus AD ratio', ours: ratio(calc(r, 'TotalDamage'), 'bonusAd'), wiki: wikiRatio(w, /bonus AD/) }, { what: 'AP ratio', ours: ratio(calc(r, 'TotalDamage'), 'ap'), wiki: wikiRatio(w, /AP/) }, { what: 'cooldown', ours: r.cooldown as number, wiki: cd(w) }],
  8010: (r, w) => [{ what: 'adaptive force per stack by level', ours: calc(r, 'AdaptivePerStackByLevel').perLevel, wiki: levelFormula(w, /Each stack/) }, { what: 'max stacks', ours: cst(r, 'MaxStacks'), wiki: Number(/stacking up to (\d+) times/.exec(w)![1]) }, { what: 'heal % (melee / ranged)', ours: [cst(r, 'HealingPercent'), cst(r, 'RangedHealingPercent')], wiki: (/heal for \{\{rd\|([\d.]+)%\|([\d.]+)%/.exec(w)!).slice(1, 3).map((x) => Number(x) / 100) }],
  8005: (r, w) => [{ what: 'damage by level', ours: calc(r, 'DamageByLevel').perLevel, wiki: levelFormula(w) }, { what: 'damage amp', ours: cst(r, 'BonusPercentDamage'), wiki: Number(/grant you ([\d.]+)% increased damage/.exec(w)![1]) / 100 }, { what: 'cooldown', ours: r.cooldown as number, wiki: cd(w) }],
  8369: (r, w) => [{ what: 'cooldown by level', ours: calc(r, 'Cooldown').perLevel, wiki: levelFormula(field(w, 'cooldown')) }, { what: 'bonus damage', ours: cst(r, 'DamageAmp'), wiki: Number(/deal \{\{as\|([\d.]+)% bonus true damage/.exec(w)![1]) / 100 }, { what: 'gold share (melee)', ours: cst(r, 'GoldPercentBonus'), wiki: Number(/\{\{rd\|([\d.]+)%\|([\d.]+)%\}\} of all bonus damage/.exec(w)![1]) / 100 }, { what: 'gold share (ranged)', ours: cst(r, 'GoldPercentBonusRanged'), wiki: Number(/\{\{rd\|([\d.]+)%\|([\d.]+)%\}\} of all bonus damage/.exec(w)![2]) / 100 }],
  8128: (r, w) => [{ what: 'base damage', ours: calc(r, 'TotalDamage').perLevel[0], wiki: Number(/deals ([\d.]+) \{\{as\|\(\+ ([\d.]+) per Soul\)/.exec(w)![1]) }, { what: 'damage per soul', ours: cst(r, 'DamagePerSoulEssence'), wiki: Number(/deals ([\d.]+) \{\{as\|\(\+ ([\d.]+) per Soul\)/.exec(w)![2]) }, { what: 'bonus AD ratio', ours: ratio(calc(r, 'TotalDamage'), 'bonusAd'), wiki: wikiRatio(w, /bonus AD/) }, { what: 'AP ratio', ours: ratio(calc(r, 'TotalDamage'), 'ap'), wiki: wikiRatio(w, /AP/) }, { what: 'cooldown', ours: r.cooldown as number, wiki: cd(w) }],
  8437: (r, w) => [{ what: 'damage % max health (melee)', ours: ratio(calc(r, 'DamageCalc'), 'maxHealth'), wiki: Number(/equal to \{\{as\|\{\{rd\|([\d.]+)%\|([\d.]+)%/.exec(w)![1]) / 100 }, { what: 'damage % max health (ranged)', ours: ratio({ ...calc(r, 'DamageCalc'), ...calc(r, 'DamageCalc').ranged! } as CalculationValue, 'maxHealth'), wiki: Number(/equal to \{\{as\|\{\{rd\|([\d.]+)%\|([\d.]+)%/.exec(w)![2]) / 100 }, { what: 'heal % max health (melee)', ours: ratio(calc(r, 'HealCalc'), 'maxHealth'), wiki: Number(/heal you for \{\{as\|\{\{rd\|([\d.]+)%/.exec(w)![1]) / 100 }, { what: 'permanent health (melee / ranged)', ours: [cst(r, 'MaxHealthPerProc'), cst(r, 'RangedHealthPerProc')], wiki: (/\{\{rd\|(\d+)\|(\d+)\}\} bonus health/.exec(w)!).slice(1, 3).map(Number) }],
  8214: (r, w) => [{ what: 'damage by level', ours: calc(r, 'DamageCalc').perLevel, wiki: levelFormula(w) }, { what: 'shield by level', ours: calc(r, 'ShieldCalc').perLevel, wiki: levelFormula(w, /shielding them for/) }, { what: 'shield duration', ours: cst(r, 'ShieldDuration'), wiki: Number(/for ([\d.]+) seconds\./.exec(w.slice(w.search(/shielding them for/)))![1]) }],
  8229: (r, w) => [{ what: 'damage by level', ours: calc(r, 'DamageCalc').perLevel, wiki: levelFormula(w) }, { what: 'cooldown by level', ours: calc(r, 'CooldownCalc').perLevel, wiki: levelFormula(field(w, 'cooldown') + ' ') }],
  8008: (r, w) => [{ what: 'attack speed per stack (melee)', ours: calc(r, 'ASPerStack').perLevel[0], wiki: Number(/\{\{rd\|([\d.]+)%/.exec(w)![1]) / 100 }, { what: 'attack speed per stack (ranged)', ours: calc(r, 'ASPerStack').ranged!.perLevel[0], wiki: arith(/\{\{ap\|([\d.*]+)\}\}%/.exec(w)![1], 0) / 100 }, { what: 'damage by level (melee)', ours: calc(r, 'NoteDamage').perLevel, wiki: levelFormula(w, /deals them/) }, { what: 'damage by level (ranged)', ours: calc(r, 'NoteDamage').ranged!.perLevel, wiki: levelFormula(w, /deals them/, true) }],
  8021: (r, w) => [{ what: 'heal by level (melee)', ours: calc(r, 'HealAmount').perLevel, wiki: levelFormula(w, /heal you for/) }, { what: 'heal by level (ranged)', ours: calc(r, 'HealAmount').ranged!.perLevel, wiki: levelFormula(w, /heal you for/, true) }, { what: 'move speed (melee)', ours: calc(r, 'MoveSpeedCalc').perLevel[0], wiki: Number(/\{\{rd\|([\d.]+)%\|([\d.]+)%\}\}\|ms/.exec(w)![1]) / 100 }, { what: 'move speed (ranged)', ours: calc(r, 'MoveSpeedCalc').ranged!.perLevel[0], wiki: Number(/\{\{rd\|([\d.]+)%\|([\d.]+)%\}\}\|ms/.exec(w)![2]) / 100 }],
  9923: (r, w) => [{ what: 'damage by level', ours: calc(r, 'BonusDamage').perLevel, wiki: levelFormula(w, /basic attacks deal/) }, { what: 'attack speed (melee)', ours: cst(r, 'ASBoost'), wiki: Number(/\{\{rd\|([\d.]+)%\|([\d.]+)%\}\} bonus attack speed/.exec(w)![1]) / 100 }, { what: 'attack speed (ranged)', ours: cst(r, 'ASBoostRanged'), wiki: Number(/\{\{rd\|([\d.]+)%\|([\d.]+)%\}\} bonus attack speed/.exec(w)![2]) / 100 }, { what: 'cooldown', ours: r.cooldown as number, wiki: cd(w) }],
  8439: (r, w) => [{ what: 'damage by level', ours: calc(r, 'DamageCalc').perLevel, wiki: levelFormula(w, /shockwave that deals/) }, { what: 'resist cap by level', ours: calc(r, 'MaxResistCalc').perLevel, wiki: levelFormula(w, /capped at/) }, { what: 'flat resists', ours: cst(r, 'FlatResists'), wiki: Number(/static \{\{as\|([\d.]+)\|armor\}\}/.exec(w)![1]) }, { what: 'bonus health ratio', ours: ratio(calc(r, 'DamageCalc'), 'bonusHealth'), wiki: Number(/\(\+ ([\d.]+)% of your bonus health\)/.exec(w)![1]) / 100 }],
  8465: (r, w) => [{ what: 'shield by level', ours: calc(r, 'ShieldCalc').perLevel, wiki: levelFormula(w, /gain a shield for/) }, { what: 'damage threshold by level (tooltip calculation)', ours: calc(r, 'ThresholdCalc').perLevel, wiki: levelFormula(w, /would take/) }, { what: 'cooldown by level', ours: calc(r, 'CooldownCalc').perLevel, wiki: levelFormula(field(w, 'cooldown')) }, { what: 'shield duration', ours: cst(r, 'ShieldDuration'), wiki: Number(/for ([\d.]+) seconds\./.exec(w.slice(w.search(/gain a shield for/)))![1]) }],
  8139: (r, w) => [{ what: 'heal by level', ours: calc(r, 'HealCalc').perLevel, wiki: levelFormula(w) }, { what: 'cooldown', ours: r.cooldown as number, wiki: cd(w) }],
  8126: (r, w) => [{ what: 'damage by level', ours: calc(r, 'DamageCalc').perLevel, wiki: levelFormula(w) }, { what: 'cooldown', ours: r.cooldown as number, wiki: cd(w) }],
  8143: (r, w) => [{ what: 'damage by level', ours: calc(r, 'BaseDamage').perLevel, wiki: levelFormula(w) }, { what: 'cooldown', ours: r.cooldown as number, wiki: cd(w) }],
  8473: (r, w) => [{ what: 'block by level', ours: calc(r, 'BlockCalc').perLevel, wiki: levelFormula(w) }, { what: 'cooldown', ours: r.cooldown as number, wiki: cd(w) }],
  8401: (r, w) => [{ what: 'damage by level', ours: calc(r, 'DamageByLevel').perLevel, wiki: levelFormula(w) }, { what: 'bonus health %', ours: cst(r, 'BonusHealthRatio') / 100, wiki: Number(/\(\+ ([\d.]+)% bonus health\)/.exec(w)![1]) / 100 }, { what: 'shield amount %', ours: cst(r, 'ShieldRatio') / 100, wiki: Number(/\(\+ ([\d.]+)% shield amount\)/.exec(w)![1]) / 100 }],
  8237: (r, w) => [{ what: 'damage by level', ours: calc(r, 'DamageCalc').perLevel, wiki: levelFormula(w) }, { what: 'cooldown', ours: cst(r, 'BurnlockoutDuration'), wiki: cd(w) }],
  8009: (r, w) => [{ what: 'mana restored by level (melee)', ours: calc(r, 'RegenAmount').perLevel, wiki: levelFormula(w, /Damaging an enemy champion restores/) }, { what: 'mana restored by level (ranged)', ours: calc(r, 'RegenAmount').ranged?.perLevel ?? calc(r, 'RegenAmount').perLevel, wiki: levelFormula(w, /Damaging an enemy champion restores/, true) }, { what: 'takedown restore', ours: cst(r, 'PercentManaRestore'), wiki: Number(/restores \{\{as\|([\d.]+)% of your/.exec(w)![1]) / 100 }, { what: 'cooldown', ours: cst(r, 'CooldownDuration'), wiki: Number(/\(([\d.]+) second cooldown\)/.exec(w)![1]) }],
};
/** differences RESEARCH.md explains (key = "<id>:<what>") */
export const EXPLAINED: Record<string, string> = {
  '8465:damage threshold by level (tooltip calculation)': 'bin ThresholdCalc (what the in-game tooltip shows) is 40-150, the bin constants ThresholdMin / ThresholdMax are 50 / 165 and the wiki says 50-165: the tooltip calculation reuses the shield numbers; RESEARCH.md §5',
  '8465:shield duration': 'bin ShieldDuration 1.5 s (tooltip: "a shield for 1.5s") vs wiki 2 s; RESEARCH.md §5',
  '8009:mana restored by level (ranged)': 'ranged champions restore 80% (tooltip "(80% for ranged)" and wiki); the bin calculation RegenAmount has no ranged multiplier, so runes.json carries the melee curve only; RESEARCH.md §5',
};

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.006 * Math.abs(b), 0.011);
const rows: { id: number; name: string; what: string; ours: string; wiki: string; ok: boolean; explained?: string }[] = [];
const fmtV = (v: number | number[]) => (Array.isArray(v) ? (v.length === 18 ? `L1 ${+v[0].toFixed(3)}, L9 ${+v[8].toFixed(3)}, L18 ${+v[17].toFixed(3)}` : v.map((x) => +x.toFixed(4)).join(' / ')) : String(+v.toFixed(4)));
for (const [idS, fn] of Object.entries(CHECKS)) {
  const id = Number(idS);
  const r = file.runes.find((x) => x.id === id)!;
  let checks: Check[];
  try { checks = fn(r, wiki(id)); } catch (e) { throw new Error(`${id} ${r.name}: ${(e as Error).message}`); }
  for (const c of checks) {
    const ok = Array.isArray(c.ours) ? Array.isArray(c.wiki) && c.ours.every((x, i) => near(x, (c.wiki as number[])[i])) : !Array.isArray(c.wiki) && near(c.ours, c.wiki);
    rows.push({ id, name: r.name, what: c.what, ours: fmtV(c.ours), wiki: fmtV(c.wiki), ok, ...(!ok && EXPLAINED[`${id}:${c.what}`] ? { explained: EXPLAINED[`${id}:${c.what}`] } : {}) });
  }
}
// ---- stat shards: the shard table of the wiki page "Rune (League of Legends)" (cached as wiki-cache/shards.wikitext)
{
  const w = fs.readFileSync(path.join(PKG, 'wiki-cache', 'shards.wikitext'), 'utf8');
  const table = w.slice(0, w.indexOf('== ', w.indexOf('Rune shard')));
  const line = (icon: string) => { const m = new RegExp(`Rune shard ${icon}\\.png[^\\n]*`).exec(table); if (!m) throw new Error(`shard ${icon} not in the wiki table`); return m[0]; };
  const num = (l: string, re: RegExp) => Number(re.exec(l)![1]);
  const S: [number, string, (r: RuneRecord) => number | number[], (l: string) => number | number[]][] = [
    [5008, 'Adaptive Force', (r) => cst(r, 'StatGain2'), (l) => num(l, /\{\{adaptive\|([\d.]+)\}\}/)],
    [5005, 'Attack Speed', (r) => cst(r, 'StatGain'), (l) => num(l, /([\d.]+)% '''bonus''' attack speed/)],
    [5007, 'Cooldown Reduction', (r) => cst(r, 'HasteGain'), (l) => num(l, /([\d.]+) ability haste/)],
    [5010, 'Movement Speed', (r) => cst(r, 'StatGain1'), (l) => num(l, /([\d.]+)\}\}% '''bonus''' movement speed/)],
    [5001, 'Health Scaling', (r) => calc(r, 'HealthByLevel').perLevel, (l) => Array.from({ length: 18 }, (_, i) => arith(/\{\{pp\|([^|{}]+?) for 20/.exec(l)![1], i + 1))],
    [5011, 'Health', (r) => cst(r, 'StatGain'), (l) => num(l, /([\d.]+) '''bonus''' health/)],
    [5013, 'Tenacity and Slow Resist', (r) => cst(r, 'StatGain'), (l) => num(l, /<br \/>([\d.]+)% \{\{tip\|tenacity/)],
  ];
  for (const [id, icon, ours, wk] of S) {
    const r = file.runes.find((x) => x.id === id)!;
    const o = ours(r), wv = wk(line(icon));
    const ok = Array.isArray(o) ? Array.isArray(wv) && o.every((x, i) => near(x, (wv as number[])[i])) : !Array.isArray(wv) && near(o, wv);
    rows.push({ id, name: r.name, what: 'shard value', ours: fmtV(o), wiki: fmtV(wv), ok });
  }
}
const bad = rows.filter((x) => !x.ok && !x.explained);
const out = { meta: { generatedAt: new Date().toISOString(), runes: Object.keys(CHECKS).length, shards: 7, checks: rows.length, match: rows.filter((x) => x.ok).length, explainedDifferences: rows.filter((x) => x.explained).length, unexplained: bad.length, source: 'wiki-cache/<id>.wikitext (Template:Rune data <name>, fetched 2026-12-05)' }, rows };
fs.writeFileSync(path.join(PKG, 'wiki-check.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`wiki check: ${out.meta.runes} runes + 7 shards, ${rows.length} numbers — ${out.meta.match} match, ${out.meta.explainedDifferences} explained differences, ${bad.length} unexplained`);
for (const b of rows.filter((x) => !x.ok)) console.log(`  ${b.explained ? 'explained' : 'DIFF'} ${b.id} ${b.name} ${b.what}: ours ${b.ours} | wiki ${b.wiki}`);
if (bad.length) process.exit(1);
