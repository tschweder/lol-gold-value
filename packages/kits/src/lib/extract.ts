// Raw extraction: Data Dragon + CommunityDragon bins + string table -> per-champion
// structures the heuristics and overrides work on. Traps handled here are the ones
// documented in docs/research/data-sources.md §6.3:
//   - cooldowns come from `Cooldown.values` (the legacy `cooldownTime` array can be stale)
//   - rank arrays: cooldown / DataValues are indexed [rank], mana is indexed [rank-1]
//   - missing cooldown field = engine default 10 s; missing mana field = 0
//   - DataValuesModeOverride blocks (URF, ARAM, cherry ...) are never merged
import fs from 'node:fs';
import path from 'node:path';
import { RAW, readJson, r, mv, binHash } from './util.ts';
import { evalCalc, LEVELS, describe } from './calc.ts';
import type { Value, Ctx } from './calc.ts';

export interface RankValue {
  base: number[]; // per requested (rank, level) pair
  ratios: Record<string, number[]>;
  opaque: string[];
  critK?: number;
  percent: boolean;
  levelScaled: boolean;
}
export interface CalcEntry { key: string; name: string; value: RankValue; ranged: RankValue | null; conditional?: string }
export interface SpellData {
  objectName: string;
  path: string;
  maxRank: number;
  cooldown: number[];
  cooldownDefaulted: boolean;
  cost: number[];
  tags: string[];
  targetingType: string | null;
  castRange: number[];
  maxAmmo: number | null;
  ammoRecharge: number[] | null;
  ammoIgnoresHaste: boolean;
  cooldownIgnoresHaste: boolean;
  toggleFlag: boolean;
  applyAttackEffect: boolean;
  minimapTargeting: boolean;
  channelDuration: number[] | null;
  dataValues: Record<string, number[]>; // lower-cased name -> per rank
  calcs: Record<string, CalcEntry>; // lower-cased name (or hash) -> entry
  tooltip: string;
  costKey: string;
}

let _dd: any, _strings: any, _cdSummary: any;
export const ddragon = (): any => (_dd ??= readJson(path.join(RAW, 'ddragon/championFull.json')));
export const strings = (): Record<string, string> => (_strings ??= readJson(path.join(RAW, 'cdragon/lol.stringtable.json')).entries);

const binCache = new Map<string, any>();
export function loadBin(id: string): any {
  const key = id.toLowerCase();
  if (!binCache.has(key)) binCache.set(key, readJson(path.join(RAW, 'cdragon/characters', key + '.bin.json')));
  return binCache.get(key);
}
export function rootRecord(bin: any): any {
  for (const [k, v] of Object.entries<any>(bin)) if (v && v.__type === 'CharacterRecord' && /CharacterRecords\/Root$/i.test(k)) return v;
  throw new Error('no CharacterRecord root');
}
/** Find a SpellObject by full path, "Ability/Spell" suffix, object name or script name (case-insensitive). */
export function findSpell(bin: any, champ: string, spellName: string): any | null {
  const want = `Characters/${champ}/Spells/${spellName}`.toLowerCase();
  const lowerFull = spellName.toLowerCase();
  let byName: any = null;
  const last = spellName.split('/').pop()!.toLowerCase();
  for (const [k, v] of Object.entries<any>(bin)) {
    if (!v || v.__type !== 'SpellObject') continue;
    const kl = k.toLowerCase();
    if (kl === want || kl === lowerFull) return v;
    if (!byName && ((v.mScriptName || '').toLowerCase() === last || kl.endsWith('/' + last))) byName = v;
  }
  return byName;
}
export function clientChampion(key: number): any | null {
  const p = path.join(RAW, 'cdragon/champions', `${key}.json`);
  return fs.existsSync(p) ? readJson(p) : null;
}

/** Tooltip template from the string table, with {{Key}} includes expanded. */
export function tooltipFor(spellObj: any, which: 'keyTooltip' | 'keyTooltipExtended' = 'keyTooltip'): string {
  const keys = spellObj?.mSpell?.mClientData?.mTooltipData?.mLocKeys ?? {};
  const st = strings();
  let t = st[String(keys[which] ?? '').toLowerCase()] ?? '';
  for (let guard = 0; guard < 8; guard++) {
    // {{Key}} include; {{Key_@Var@}} is a state-dependent include (evolved / empowered / form): the base state 0 is used
    const m = /\{\{\s*([A-Za-z0-9_.:@]+?)\s*\}\}/.exec(t);
    if (!m) break;
    const key = m[1].toLowerCase().replace(/@[^@]+@/g, '0');
    t = t.slice(0, m.index) + (st[key] ?? '') + t.slice(m.index + m[0].length);
  }
  return t;
}

/** Typical champion level at which an ability has rank k (used to collapse level-scaled values to per-rank numbers). */
export function levelsForRanks(slot: 'Q' | 'W' | 'E' | 'R' | 'P', maxRank: number): number[] {
  if (slot === 'R' && maxRank === 3) return [6, 11, 16];
  if (slot === 'R' && maxRank === 4) return [1, 6, 11, 16];
  return Array.from({ length: maxRank }, (_, i) => Math.min(18, 1 + i * 3)); // 1,4,7,10,13(,16)
}

function collapse(perPair: { v: Value; percent: boolean }[], levels: number[]): RankValue {
  const keys = new Set<string>();
  for (const p of perPair) for (const k of Object.keys(p.v.ratios)) keys.add(k);
  const out: RankValue = { base: [], ratios: {}, opaque: [], percent: perPair[0]?.percent ?? false, levelScaled: false };
  for (const k of keys) out.ratios[k] = [];
  perPair.forEach((p, i) => {
    const li = levels[i] - 1;
    out.base.push(r(p.v.base[li], 5));
    for (const k of keys) out.ratios[k].push(r(p.v.ratios[k]?.[li] ?? 0, 6));
    for (const o of p.v.opaque) if (!out.opaque.includes(o)) out.opaque.push(o);
    if (p.v.critK) out.critK = r(p.v.critK, 4);
    const varies = (arr: number[]) => arr.some((x) => Math.abs(x - arr[0]) > 1e-9);
    if (varies(p.v.base) || Object.values(p.v.ratios).some(varies)) out.levelScaled = true;
  });
  for (const k of [...keys]) if (out.ratios[k].every((x) => Math.abs(x) < 1e-9)) delete out.ratios[k];
  return out;
}

/**
 * Evaluate every calculation of a spell object for the given (rank, level) pairs.
 * `ranks[i]` is the 1-based rank whose data values are used, `levels[i]` the champion level.
 */
export function readSpell(bin: any, spellObj: any, ranks: number[], levels: number[]): SpellData {
  const sp = spellObj.mSpell || {};
  const dvs: Record<string, number[]> = {};
  for (const dv of sp.DataValues || []) dvs[String(dv.name ?? dv.mName ?? '').toLowerCase()] = dv.values || dv.mValues || [];
  const byHash: Record<string, string> = {};
  for (const name of Object.keys(dvs)) byHash[binHash(name)] = name;
  const rawCalcs = sp.mSpellCalculations || {};
  const n = ranks.length;
  const at = (arr: number[] | undefined, rank: number, dflt = 0) => (arr ? arr[rank] ?? arr[arr.length - 1] ?? dflt : dflt);

  const calcs: Record<string, CalcEntry> = {};
  for (const [cname, calc] of Object.entries<any>(rawCalcs)) {
    const melee: { v: Value; percent: boolean }[] = [];
    const ranged: { v: Value; percent: boolean }[] = [];
    let conditional: string | undefined;
    for (let i = 0; i < n; i++) {
      const rank = ranks[i];
      const ctx: Ctx = {
        calcs: rawCalcs,
        dataValue: (name) => {
          const key = String(name).toLowerCase();
          const arr = dvs[key] ?? dvs[byHash[key]];
          return arr === undefined ? undefined : at(arr, rank);
        },
        effect: (idx) => {
          const ea = (sp.mEffectAmount || [])[idx - 1];
          return ea?.value ? ea.value[rank] ?? 0 : 0;
        },
        cross: (source, name) => {
          const other = bin[source] ?? findSpell(bin, '', String(source).split('/').pop() ?? '');
          const list = other?.mSpell?.DataValues || [];
          const hit = list.find((d: any) => String(d.name ?? '').toLowerCase() === String(name).toLowerCase() || binHash(String(d.name ?? '')) === String(name).toLowerCase());
          return hit ? at(hit.values, rank) : undefined;
        },
      };
      const res = evalCalc(calc, ctx);
      melee.push({ v: res.melee, percent: res.percent });
      if (res.ranged) ranged.push({ v: res.ranged, percent: res.percent });
      conditional ??= res.conditional;
    }
    calcs[cname.toLowerCase()] = {
      key: cname,
      name: cname,
      value: collapse(melee, levels),
      ranged: ranged.length === n ? collapse(ranged, levels) : null,
      ...(conditional ? { conditional } : {}),
    };
  }
  const maxRank = n;
  const cdRaw: number[] | undefined = sp.Cooldown?.values || sp.cooldownTime;
  const manaSrc: number[] = sp.manaValues?.values || sp.mana || [];
  const tip = sp.mClientData?.mTooltipData;
  return {
    objectName: spellObj.ObjectName ?? spellObj.mScriptName ?? '',
    path: spellObj.objectPath ?? '',
    maxRank,
    cooldown: ranks.map((rank) => (cdRaw ? r(at(cdRaw, rank), 3) : 10)),
    cooldownDefaulted: !cdRaw,
    cost: ranks.map((rank) => r(manaSrc[rank - 1] ?? 0, 3)),
    tags: sp.mSpellTags || [],
    targetingType: sp.mTargetingTypeData?.__type ?? null,
    castRange: ranks.map((rank) => at(sp.castRange, rank)),
    maxAmmo: sp.mMaxAmmo ? at(sp.mMaxAmmo, ranks[n - 1]) : null,
    ammoRecharge: sp.mAmmoRechargeTime ? ranks.map((rank) => r(at(sp.mAmmoRechargeTime, rank), 3)) : null,
    ammoIgnoresHaste: !!sp.mAmmoNotAffectedByCDR,
    cooldownIgnoresHaste: !!sp.mCooldownNotAffectedByCDR,
    toggleFlag: !!sp.bIsToggleSpell,
    applyAttackEffect: !!sp.mApplyAttackEffect,
    minimapTargeting: !!sp.mUseMinimapTargeting,
    channelDuration: sp.mChannelDuration ? ranks.map((rank) => r(at(sp.mChannelDuration, rank), 3)) : null,
    dataValues: Object.fromEntries(Object.entries(dvs).map(([k, v]) => [k, ranks.map((rank) => r(at(v, rank), 5))])),
    calcs,
    tooltip: tooltipFor(spellObj),
    costKey: String(tip?.mLocKeys?.keyCost ?? ''),
  };
}

/** Resolve a tooltip placeholder / override reference to a per-rank value: calculation first, then data value. */
export function lookup(spell: SpellData, name: string): { value: RankValue; ranged: RankValue | null; source: 'calc' | 'dataValue'; name: string } | null {
  const key = name.toLowerCase();
  const c = spell.calcs[key] ?? spell.calcs[binHash(key)];
  if (c) return { value: c.value, ranged: c.ranged, source: 'calc', name: c.name.startsWith('{') ? name : c.name };
  const dv = spell.dataValues[key];
  if (dv) return { value: { base: [...dv], ratios: {}, opaque: [], percent: false, levelScaled: false }, ranged: null, source: 'dataValue', name };
  return null;
}

export function describeRankValue(v: RankValue): string {
  const arr = (a: number[]) => (a.every((x) => x === a[0]) ? String(r(a[0], 4)) : `${r(a[0], 4)}..${r(a[a.length - 1], 4)}`);
  const bits: string[] = [];
  if (v.base.some((x) => x !== 0) || Object.keys(v.ratios).length === 0) bits.push(arr(v.base));
  for (const [k, c] of Object.entries(v.ratios)) bits.push(`${arr(c)}x${k}`);
  for (const o of v.opaque) bits.push(`[${o.slice(0, 80)}]`);
  return bits.join(' + ') + (v.critK ? ` {crit x${v.critK}}` : '') + (v.percent ? ' %' : '') + (v.levelScaled ? ' (lvl)' : '');
}
export { describe, LEVELS };

export interface BaseStats {
  health: [number, number]; mana: [number, number]; armor: [number, number]; magicResist: [number, number];
  attackDamage: [number, number]; attackSpeed: number; attackSpeedRatio: number; attackSpeedGrowthPercent: number;
  healthRegen: [number, number]; manaRegen: [number, number]; moveSpeed: number;
}
/**
 * Base stats: bin CharacterRecord merged with Data Dragon.
 * - attack damage growth: bin only (Data Dragon 16.23.1 reports 0 for every champion)
 * - health regen and resource pool: the bin omits engine defaults, so Data Dragon fills them
 * - regen is stored per second in the bin and per 5 s in Data Dragon; the kit keeps per-5-second values (the unit players see)
 */
export function baseStats(rootRec: any, dd: any, usesMana: boolean): { stats: BaseStats; attackRange: number; mismatches: string[] } {
  const s = dd.stats;
  const mismatches: string[] = [];
  const chk = (label: string, binV: number, ddV: number, tol = 0.011) => {
    if (Math.abs(binV - ddV) > tol) mismatches.push(`${label}: bin ${binV} vs ddragon ${ddV}`);
  };
  const hp = r(mv(rootRec.baseHPModifiable));
  const hpL = r(mv(rootRec.hpPerLevelModifiable));
  chk('hp', hp, s.hp); chk('hpPerLevel', hpL, s.hpperlevel);
  const ad = r(mv(rootRec.baseDamageModifiable));
  const adL = r(mv(rootRec.damagePerLevelModifiable));
  chk('attackDamage', ad, s.attackdamage);
  const armor = r(mv(rootRec.baseArmorModifiable));
  const armorL = r(mv(rootRec.armorPerLevelModifiable));
  chk('armor', armor, s.armor); chk('armorPerLevel', armorL, s.armorperlevel);
  const mr = r(mv(rootRec.baseMR));
  const mrL = r(mv(rootRec.mrPerLevel));
  chk('mr', mr, s.spellblock); chk('mrPerLevel', mrL, s.spellblockperlevel);
  const as = r(mv(rootRec.attackSpeedModifiable));
  chk('attackSpeed', as, s.attackspeed, 0.0011);
  const asRatio = r(mv(rootRec.attackSpeedRatioModifiable)) || as;
  const asL = r(mv(rootRec.attackSpeedPerLevelModifiable));
  chk('attackSpeedPerLevel', asL, s.attackspeedperlevel);
  const ms = r(mv(rootRec.baseMoveSpeedModifiable));
  chk('moveSpeed', ms, s.movespeed);
  const range = r(mv(rootRec.attackRangeModifiable));
  chk('attackRange', range, s.attackrange);
  const par = rootRec.primaryAbilityResource || {};
  const binRegen = r(mv(par['{c4ab3550}']) * 5, 3);
  const binRegenL = r(mv(par['{3a509002}']) * 5, 3);
  return {
    stats: {
      health: [hp, hpL],
      mana: usesMana ? [s.mp, s.mpperlevel] : [0, 0],
      armor: [armor, armorL],
      magicResist: [mr, mrL],
      attackDamage: [ad, adL],
      attackSpeed: as,
      attackSpeedRatio: asRatio,
      attackSpeedGrowthPercent: asL,
      healthRegen: [s.hpregen, s.hpregenperlevel],
      manaRegen: usesMana ? [s.mpregen || binRegen, s.mpregenperlevel || binRegenL] : [0, 0],
      moveSpeed: ms,
    },
    attackRange: range,
    mismatches,
  };
}
