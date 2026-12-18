#!/usr/bin/env node
// Generates data/generated/runes.json and data/generated/rune-pages.json (patch 16.23.1).
//
//   npm run generate          (inside packages/runes)
//
// Sources (all read as data, nothing is executed):
//   raw/perks.cdtb.bin.json                CommunityDragon 16.23 game/perks.cdtb.bin.json — Perk objects: constants (mEffectAmount),
//                                          calculations (mCalculations), end-of-game stat keys, tooltip keys
//   raw/perkstyles.json, raw/perks.json    CommunityDragon 16.23 plugins/rcp-be-lol-game-data (default locale): trees, rows, client text
//   raw/champion-rune-recommendations.json the client's recommended pages per champion (default pages)
//   data/raw/cdragon/lol.stringtable.json  the game's string table (same 16.23 content build): in-game tooltips and includes
//   data/raw/ddragon/runesReforged.json    Data Dragon 16.23.1: rune names, keys and icon paths
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { evalCalc } from './lib/calc.ts';
import type { Value } from './lib/calc.ts';
import { RAW, RUNES_RAW, OUT_RUNES, OUT_PAGES, PATCH, readJson, r, binHash } from './lib/util.ts';
import type { RuneRecord, RuneTree, RunesFile, RuneValue, CalculationValue, CalcRatio, EndOfGameStat, RunePagesFile, DefaultRunePage, TreeName } from './types.ts';
import { TOKENS, INCLUDES, EOG, DERIVED, COOLDOWN, TEXT_FIXES, CUT } from './overrides.ts';

const bin = readJson(path.join(RUNES_RAW, 'perks.cdtb.bin.json'));
const perksJson: any[] = readJson(path.join(RUNES_RAW, 'perks.json'));
const styles: any[] = readJson(path.join(RUNES_RAW, 'perkstyles.json')).styles;
const strings: Record<string, string> = readJson(path.join(RAW, 'cdragon/lol.stringtable.json')).entries;
const reforged: any[] = readJson(path.join(RAW, 'ddragon/runesReforged.json'));
const recs: any[] = readJson(path.join(RUNES_RAW, 'champion-rune-recommendations.json'));
const ddChamps = readJson(path.join(RAW, 'ddragon/championFull.json')).data;
const problems: string[] = [];

// ---------------------------------------------------------------- trees
const TREE_ORDER = [8000, 8100, 8200, 8400, 8300];
const trees: RuneTree[] = TREE_ORDER.map((id) => {
  const st = styles.find((s) => s.id === id);
  if (!st) throw new Error(`perkstyles.json: no style ${id}`);
  const rows = st.slots.filter((sl: any) => sl.type === 'kKeyStone' || sl.type === 'kMixedRegularSplashable').map((sl: any) => sl.perks as number[]);
  if (rows.length !== 4 || st.slots[0].type !== 'kKeyStone') throw new Error(`style ${id}: expected a keystone row and three rows`);
  return { id, name: st.name, icon: `${id}.png`, rows };
});
const statRows = (st: any) => st.slots.filter((sl: any) => sl.type === 'kStatMod').map((sl: any) => sl.perks as number[]);
const shardRows: number[][] = statRows(styles.find((s) => s.id === 8000));
for (const st of styles) if (JSON.stringify(statRows(st)) !== JSON.stringify(shardRows)) throw new Error(`style ${st.id}: different stat-shard rows`);
if (shardRows.length !== 3) throw new Error('expected three stat-shard rows');

// ---------------------------------------------------------------- bin access
const perkBin = new Map<number, { path: string; obj: any }>();
for (const [k, v] of Object.entries<any>(bin)) if (v?.__type === 'Perk') perkBin.set(v.mPerkId, { path: k, obj: v });

const STAT_NAMES: Record<string, { key: string; words: string }> = {
  'abilityPower:total': { key: 'ap', words: 'AP' }, 'abilityPower:bonus': { key: 'bonusAp', words: 'bonus AP' },
  'attackDamage:total': { key: 'ad', words: 'AD' }, 'attackDamage:bonus': { key: 'bonusAd', words: 'bonus AD' }, 'attackDamage:base': { key: 'baseAd', words: 'base AD' },
  'maxHealth:total': { key: 'maxHealth', words: 'maximum health' }, 'maxHealth:bonus': { key: 'bonusHealth', words: 'bonus health' },
  'armor:total': { key: 'armor', words: 'armor' }, 'armor:bonus': { key: 'bonusArmor', words: 'bonus armor' },
  'magicResist:total': { key: 'mr', words: 'magic resist' }, 'magicResist:bonus': { key: 'bonusMr', words: 'bonus magic resist' },
  'attackSpeed:bonus': { key: 'bonusAttackSpeed', words: 'bonus attack speed' },
  'lethality:total': { key: 'lethality', words: 'Lethality' },
  'healShieldPower:total': { key: 'healShieldPower', words: 'heal and shield power' },
};
/** stats that are themselves fractions shown as percentages (a ratio reads "x% per 10% <stat>") */
const PERCENT_STATS = new Set(['healShieldPower', 'bonusAttackSpeed']);
const fmt = (x: number, d = 2) => { const v = r(x, d); return Object.is(v, -0) ? '0' : String(v); };
const isConst = (a: number[]) => a.every((x) => Math.abs(x - a[0]) < 1e-9);

function ctxFor(sd: any) {
  const ea: Record<string, number> = sd.mEffectAmount ?? {};
  const lower: Record<string, number> = {};
  for (const [k, v] of Object.entries(ea)) { lower[k.toLowerCase()] = v; lower[binHash(k)] = v; }
  return { calcs: sd.mCalculations ?? {}, dataValue: (n: string) => lower[String(n).toLowerCase()] };
}
function ratiosOf(v: Value): { ratios: CalcRatio[]; opaque: string[] } {
  const ratios: CalcRatio[] = [];
  const opaque = [...v.opaque];
  for (const [k, c] of Object.entries(v.ratios)) {
    const s = STAT_NAMES[k];
    if (!s) opaque.push(`ratio on ${k}`);
    ratios.push({ stat: s?.key ?? k, coeff: isConst(c) ? r(c[0], 6) : c.map((x) => r(x, 6)) });
  }
  return { ratios, opaque };
}
function words(stat: string): string { return Object.values(STAT_NAMES).find((s) => s.key === stat)?.words ?? stat; }
/** "70–240 (based on level) + 10% bonus AD + 5% AP"; percent values as percentages */
function display(perLevel: number[], ratios: CalcRatio[], percent: boolean): string {
  const mult = percent ? 100 : 1, unit = percent ? '%' : '';
  const flat = isConst(perLevel) ? `${fmt(perLevel[0] * mult)}${unit}` : `${fmt(perLevel[0] * mult)}${unit}–${fmt(perLevel[17] * mult)}${unit} (based on level)`;
  const noFlat = isConst(perLevel) && perLevel[0] === 0 && ratios.length > 0;
  const bits: string[] = [];
  let tail = '';
  for (const ra of ratios) {
    const c = ra.coeff;
    if (Array.isArray(c) && c.every((x, i) => Math.abs(x - perLevel[i]) < 1e-6)) { tail = ` x (1 + ${words(ra.stat)})`; continue; } // base x (1 + stat)
    if (Array.isArray(c)) bits.push(`(+ ${fmt(c[0] * mult)}${unit}–${fmt(c[17] * mult)}${unit} x ${words(ra.stat)})`);
    else if (PERCENT_STATS.has(ra.stat)) bits.push(`(+ ${fmt((c * mult) / 10)}% per 10% ${words(ra.stat)})`);
    else if (percent) bits.push(`(+ ${fmt(c * 10000)}% per 100 ${words(ra.stat)})`);
    else bits.push(`(+ ${fmt(c * 100)}% ${words(ra.stat)})`);
  }
  if (noFlat) return bits.map((b) => b.replace(/^\(\+ /, '').replace(/\)$/, '')).join(' + ');
  return [flat + tail, ...bits].join(' ');
}
function calcValue(key: string, calc: any, ctx: any): CalculationValue {
  const res = evalCalc(calc, ctx);
  const m = ratiosOf(res.melee);
  const out: CalculationValue = { key, kind: 'calculation', perLevel: res.melee.base.map((x) => r(x, 6)), ratios: m.ratios, ...(res.percent ? { percent: true } : {}), display: '', source: 'bin' };
  let disp = display(out.perLevel, out.ratios, !!res.percent);
  if (res.ranged) {
    const rg = ratiosOf(res.ranged);
    out.ranged = { perLevel: res.ranged.base.map((x) => r(x, 6)), ratios: rg.ratios };
    const rd = display(out.ranged.perLevel, out.ranged.ratios, !!res.percent);
    if (rd !== disp) disp = `${disp} (melee) / ${rd} (ranged)`;
    m.opaque.push(...rg.opaque.filter((o) => !m.opaque.includes(o)));
  }
  if (res.conditional) m.opaque.push(res.conditional);
  out.display = disp;
  if (m.opaque.length) out.opaque = m.opaque;
  return out;
}
/** a level curve the tooltip builds from two constants (the perk script interpolates; the data has no calculation for it) */
export function derived(key: string, min: number, max: number, curve: 'derived-linear' | 'derived-stat-progression', percent = false): CalculationValue {
  const f = (i: number) => (curve === 'derived-stat-progression' ? (i * (0.7025 + 0.0175 * i)) / 17 : i / 17);
  const perLevel = Array.from({ length: 18 }, (_, i) => r(min + (max - min) * f(i), 6));
  return { key, kind: 'calculation', perLevel, ratios: [], ...(percent ? { percent: true } : {}), display: display(perLevel, [], percent), source: curve };
}

// ---------------------------------------------------------------- text
const strip = (s: string) => s
  .replace(/%i:[A-Za-z]+%/g, '')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/?(rules|li)>/gi, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ')
  .replace(/[ \t]+/g, ' ')
  .replace(/ *\n */g, '\n')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

function resolveIncludes(t: string, id: number, depth = 0): string {
  if (depth > 8) return t;
  return t.replace(/\{\{\s*([A-Za-z0-9_@.]+?)\s*\}\}/g, (_m, key: string) => {
    const lk = key.toLowerCase();
    const o = INCLUDES[`${id}:${lk}`] ?? INCLUDES[`*:${lk}`];
    if (o !== undefined) return resolveIncludes(o, id, depth + 1);
    if (/@[^@]+@/.test(key)) {
      // a variant chosen by a runtime value (AD / AP form, melee / ranged ...): show every variant
      const pre = lk.replace(/@[^@]+@.*$/, '');
      const variants = Object.keys(strings).filter((k) => k.startsWith(pre) && /^\d+$/.test(k.slice(pre.length))).sort();
      if (!variants.length) { problems.push(`${id}: include ${key} has no variants`); return ''; }
      return variants.map((v) => resolveIncludes(strings[v], id, depth + 1)).filter((x, i, a) => a.indexOf(x) === i).join(' or ');
    }
    const s = strings[lk];
    if (s === undefined) { problems.push(`${id}: include ${key} not in the string table`); return ''; }
    return resolveIncludes(s, id, depth + 1);
  });
}

function renderText(id: number, raw: string, values: RuneValue[]): { text: string; dropped: string[] } {
  // the in-game tooltip mixes effect text with live counters (@fN@ values the game fills while playing); every line is resolved
  // from the bin and a line that still needs a live value is left out (listed in dropped-tooltip-lines.json)
  let main = resolveIncludes(raw.replace(/<hr\s*\/?>/gi, '<br>'), id);
  const val = (name: string) => values.find((v) => v.key.toLowerCase() === name.toLowerCase() || v.key === binHash(name));
  const dropped: string[] = [];
  const lines = main.split(/<br\s*\/?>/i).map((line) => line.replace(/@([A-Za-z0-9_{}]+)((?:\.\d+)?)\s*((?:\*\s*[\d.]+)?)@/g, (m, name: string, _prec: string, mulRaw: string) => {
    const t = TOKENS[`${id}:${name}`];
    if (t !== undefined) return typeof t === 'function' ? t(values) : t;
    const v = val(name);
    if (!v) return m; // left for the counter filter below
    const mul = mulRaw ? Number(mulRaw.replace(/[*\s]/g, '')) : 1;
    if (v.kind === 'constant') return fmt(v.value * mul);
    if (mul !== 1) return display(v.perLevel.map((x) => x * mul), v.ratios, false);
    return v.display;
  }));
  const kept = lines.filter((l) => { if (/@[^@]+@/.test(l)) { dropped.push(strip(l)); return false; } return true; });
  let text = strip(kept.join('<br>'));
  text = text.replace(/\(based on level\)( [^.\n]{0,40})? \(based on level\)/g, '(based on level)$1')
    .replace(/ \(based on level\)(s|%)/g, '$1 (based on level)')
    .replace(/\(\s*\)/g, '').replace(/ +([.,])/g, '$1').replace(/ {2,}/g, ' ');
  for (const [from, to] of TEXT_FIXES[id] ?? []) { if (!text.includes(from)) problems.push(`${id}: text fix "${from}" does not apply`); text = text.split(from).join(to); }
  const cut = CUT[id];
  if (cut) { const at = text.search(cut); if (at < 0) problems.push(`${id}: cut ${cut} does not apply`); else { dropped.push(text.slice(at)); text = text.slice(0, at).trim(); } }
  return { text, dropped };
}

// ---------------------------------------------------------------- end-of-game stats
function eogStats(id: number, keys: string[]): EndOfGameStat[] {
  const out: EndOfGameStat[] = [];
  const hand = EOG[id];
  if (hand) return hand;
  for (const k of keys) {
    const desc = strip(strings[k.toLowerCase()] ?? '');
    for (const m of desc.matchAll(/@eogvar(\d)@/g)) {
      const n = Number(m[1]) as 1 | 2 | 3;
      if (out.some((x) => x.var === n)) continue;
      const label = desc.replace(/@eogvar\d@/g, '').replace(/[:\s-]+$/, '').trim();
      const l = label.toLowerCase();
      const meaning: EndOfGameStat['meaning'] = /shield/.test(l) ? 'shielding' : /mitigated|blocked|reduced/.test(l) ? 'mitigated' : /heal|health restored/.test(l) ? 'healing'
        : /damage/.test(l) ? 'damage' : /gold/.test(l) ? 'gold' : /second|time/.test(l) ? 'time' : /stacks|souls|mementos/.test(l) ? 'stacks' : 'other';
      out.push({ var: n, label, meaning });
    }
  }
  return out;
}

// ---------------------------------------------------------------- runes
const treeOf = new Map<number, { tree: RuneTree; row: number }>();
for (const t of trees) t.rows.forEach((row, i) => row.forEach((id) => treeOf.set(id, { tree: t, row: i })));
const shardIds = [...new Set(shardRows.flat())];
const reforgedRune = new Map<number, any>();
for (const t of reforged) for (const sl of t.slots) for (const ru of sl.runes) reforgedRune.set(ru.id, { ...ru, treeKey: t.key });

const runes: RuneRecord[] = [];
const droppedLines: Record<number, string[]> = {};
for (const id of [...treeOf.keys(), ...shardIds]) {
  const pb = perkBin.get(id);
  if (!pb) throw new Error(`rune ${id}: no Perk object in perks.cdtb.bin.json`);
  const pj = perksJson.find((x) => x.id === id);
  if (!pj) throw new Error(`rune ${id}: not in perks.json`);
  const ddr = reforgedRune.get(id);
  const isShard = shardIds.includes(id);
  if (!isShard && !ddr) throw new Error(`rune ${id}: not in runesReforged.json`);
  const sd = pb.obj.mScript?.mSpellScriptData ?? {};
  const ctx = ctxFor(sd);
  const values: RuneValue[] = [];
  const modes: Record<string, Record<string, number>> = {};
  for (const [mode, o] of Object.entries<any>(sd.mEffectAmountGameMode ?? {})) for (const [k, v] of Object.entries<number>(o.mEffectAmountPerMode ?? {})) (modes[k] ??= {})[mode] = r(v, 6);
  // hashed constant names ("{1b48f5ea}") get their real name back when the tooltip uses it (@Adaptive5@ -> fnv1a hash)
  const tipNames = new Map<string, string>();
  for (const t of String(strings[String(pb.obj.mTooltipNameLocalizationKey ?? '').toLowerCase()] ?? '').matchAll(/@([A-Za-z][A-Za-z0-9_]*)/g)) tipNames.set(binHash(t[1]), t[1]);
  for (const [k, v] of Object.entries<number>(sd.mEffectAmount ?? {})) { const key = /^\{[0-9a-f]{8}\}$/.test(k) && tipNames.has(k) ? tipNames.get(k)! : k; values.push({ key, kind: 'constant', value: r(v, 6), ...(modes[k] ? { modes: modes[k] } : {}) }); }
  for (const [k, c] of Object.entries<any>(sd.mCalculations ?? {})) values.push(calcValue(k, c, ctx));
  // level curves derived from constant pairs (used by the tooltip tokens; RESEARCH.md: curve check)
  for (const d of DERIVED[id] ?? []) {
    const a = values.find((v) => v.key === d.min) as any, b = values.find((v) => v.key === d.max) as any;
    if (!a || !b) throw new Error(`rune ${id}: derived curve ${d.key} needs constants ${d.min} / ${d.max}`);
    values.push(derived(d.key, a.value * (d.scale ?? 1), b.value * (d.scale ?? 1), d.curve, d.percent));
  }
  const tipKey = String(pb.obj.mTooltipNameLocalizationKey ?? '').toLowerCase();
  const rawText = strings[tipKey];
  if (!rawText) throw new Error(`rune ${id}: tooltip ${tipKey} not in the string table`);
  const { text, dropped } = renderText(id, rawText, values);
  if (dropped.length) droppedLines[id] = dropped;
  if (/@|\{\{|%i:/.test(text)) problems.push(`${id} ${pj.name}: unresolved token in text: ${text.slice(0, 160)}`);
  // cooldown: a Cooldown calculation (per level) or constant
  let cooldown: number | number[] | undefined;
  const cdCalc = values.find((v) => v.kind === 'calculation' && /^cooldown(calc)?$/i.test(v.key)) as CalculationValue | undefined;
  const cdConst = values.find((v) => v.kind === 'constant' && /^(cooldown|cooldownseconds|cooldownduration|cooldowntime|rechargetime)$/i.test(v.key));
  if (cdCalc) cooldown = isConst(cdCalc.perLevel) ? cdCalc.perLevel[0] : cdCalc.perLevel;
  else if (cdConst && cdConst.kind === 'constant') cooldown = cdConst.value;
  if (COOLDOWN[id] !== undefined) cooldown = COOLDOWN[id] ?? undefined;
  const t = treeOf.get(id);
  const shardRowsOf = shardRows.map((row, i) => (row.includes(id) ? i : -1)).filter((i) => i >= 0);
  const name: string = isShard ? pj.name : ddr.name;
  const key: string = isShard ? `StatMod${String(pb.path).split('/').pop()}` : ddr.key;
  const eog = eogStats(id, pb.obj.mEndOfGameStatDescriptions ?? []);
  const rec: RuneRecord = {
    id, key, name,
    tree: (isShard ? 'Shards' : t!.tree.name) as TreeName,
    treeId: isShard ? 5000 : t!.tree.id,
    row: (isShard ? shardRowsOf[0] : t!.row) as RuneRecord['row'],
    icon: `${id}.png`,
    text, rawText, textHash: createHash('sha256').update(JSON.stringify([name, 'rune', text.replace(/\s+/g, ' ').trim()])).digest('hex').slice(0, 12),
    values,
    ...(cooldown !== undefined ? { cooldown } : {}),
    ...(eog.length ? { endOfGameStats: eog } : {}),
    ...(isShard ? { shardRows: shardRowsOf } : {}),
    shortText: strip(String(pj.shortDesc ?? '')),
    binPath: pb.path,
  };
  runes.push(rec);
}

// ---------------------------------------------------------------- default pages
const pages: RunePagesFile = {};
const recDate = (e: any) => String(e.runeRecommendations?.[0]?.recommendationId ?? '').split('.')[0];
for (const [champId, d] of Object.entries<any>(ddChamps)) {
  const key = Number(d.key);
  const entries = recs.filter((e) => e.championId === key).sort((a, b) => recDate(b).localeCompare(recDate(a)));
  const latest = entries[0];
  if (!latest) { problems.push(`${champId}: no rune recommendation`); continue; }
  const rift = latest.runeRecommendations.filter((x: any) => x.mapId === 11 && x.isDefaultPosition);
  if (!rift.length) { problems.push(`${champId}: no Summoner's Rift default-position recommendation`); continue; }
  const toPage = (x: any) => ({ primaryStyle: x.primaryPerkStyleId, subStyle: x.secondaryPerkStyleId, perks: x.perkIds.slice(0, 6), shards: x.perkIds.slice(6, 9) });
  const first = rift[0];
  const page: DefaultRunePage = {
    ...toPage(first),
    source: `CommunityDragon 16.23 plugins/rcp-be-lol-game-data/global/default/v1/champion-rune-recommendations.json, recommendationId ${first.recommendationId} (map 11, default position ${first.position})`,
    position: first.position, championKey: key,
    ...(rift.length > 1 ? { alternatives: rift.slice(1).map((x: any) => ({ ...toPage(x), position: x.position, recommendationId: x.recommendationId })) } : {}),
  };
  pages[champId] = page;
}

// ---------------------------------------------------------------- write
const byTree: Record<string, number> = {};
for (const ru of runes) byTree[ru.tree] = (byTree[ru.tree] ?? 0) + 1;
const file: RunesFile = {
  meta: {
    patch: PATCH, generatedAt: new Date().toISOString(),
    sources: {
      bin: `CommunityDragon 16.23 game/perks.cdtb.bin.json (${readJson(path.join(RAW, 'cdragon/content-metadata.json')).version})`,
      client: 'CommunityDragon 16.23 plugins/rcp-be-lol-game-data/global/default/v1/perks.json, perkstyles.json',
      strings: 'data/raw/cdragon/lol.stringtable.json (same content build)',
      ddragon: 'Data Dragon 16.23.1 runesReforged.json (names, keys, icon paths)',
    },
    counts: { runes: runes.filter((x) => x.tree !== 'Shards').length, byTree, shards: shardIds.length, keystones: trees.reduce((n, t) => n + t.rows[0].length, 0), withEndOfGameStats: runes.filter((x) => x.endOfGameStats?.length).length },
    legality: {
      rules: [
        'primary tree: exactly one rune from each of its four rows (row 0 = keystone)',
        'secondary tree: a different tree than the primary; exactly two runes from two DIFFERENT rows among rows 1-3 (never a keystone)',
        'stat shards: exactly one from each of the three shard rows (offense, flex, defense); the same shard may be picked in two rows where it appears in both',
        'any tree may be primary or secondary of any other (perkstyles.json allowedSubStyles lists all four others for every tree)',
      ],
      primaryRows: 4, secondaryPicks: 2, shardRows: 3,
    },
    conventions: [
      'values: constants are the Summoner\'s Rift numbers of the bin (other modes in `modes`); calculations are per champion level, index 0 = level 1',
      'ratios: stat names as in the kits (ap, bonusAp, ad, bonusAd, maxHealth, bonusHealth, armor, bonusArmor, mr, bonusMr, bonusAttackSpeed); coefficients are fractions',
      'text: the in-game tooltip (string table) with every value resolved from the bin, without the live counters that follow <hr>; rawText keeps the tooltip verbatim',
      'adaptive force: 1 adaptive force = 1 AP or 0.6 AD (the shard bin has StatGain1 5.4 AD / StatGain2 9 AP)',
      'textHash: sha256 over (name, "rune", text), first 12 hex chars (as item passives)',
    ],
  },
  trees, shardRows, runes,
};
if (problems.length) { for (const p of problems) console.error('PROBLEM ' + p); process.exit(1); }
fs.mkdirSync(path.dirname(OUT_RUNES), { recursive: true });
fs.writeFileSync(OUT_RUNES, JSON.stringify(file, null, 1) + '\n');
fs.writeFileSync(OUT_PAGES, JSON.stringify(pages, null, 1) + '\n');
fs.writeFileSync(path.join(path.dirname(RUNES_RAW), 'dropped-tooltip-lines.json'), JSON.stringify({ note: 'tooltip lines left out of `text` because they show live in-game counters (a @fN@ value the data cannot fill); written by src/generate.ts', lines: droppedLines }, null, 1) + '\n');
console.log(`wrote ${OUT_RUNES}: ${JSON.stringify(file.meta.counts)}; ${OUT_PAGES}: ${Object.keys(pages).length} champions`);

