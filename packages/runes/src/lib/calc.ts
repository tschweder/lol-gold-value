// Copied from packages/kits/src/lib/calc.ts (packages/runes is self-contained; no runtime import of packages/kits).
// Additions for runes: IsMeleeCastRequirement conditionals, stat-progression level interpolation.
// Evaluator for the "GameCalculation" structures in League .bin data
// (SpellObject.mSpell.mSpellCalculations). Ported from scripts/recon/lib/calc.mjs
// (recon pass) and extended with:
//   - crit-scaling products: (1 + k x critChance x (critDamage - 1)) x X  ->  X with critK = k
//   - cross-spell data values ({9e9e2e5c} parts) resolved through ctx.cross
// A Value is symbolic: flat part per champion level + coefficient per scaling source.
import { r, binHash } from './util.ts';

export const LEVELS = 18;

// Stat ids used by Stat*CalculationPart.mStat (undocumented enum; see
// docs/research/data-sources.md §6.3 for the evidence behind each row).
export const STAT_ENUM: Record<number, string> = {
  0: 'abilityPower',
  1: 'armor',
  2: 'attackDamage',
  4: 'attackSpeed',
  6: 'magicResist',
  7: 'moveSpeed',
  8: 'critChance',
  9: 'critDamage',
  10: 'abilityHaste', // guess
  12: 'maxHealth',
  13: 'currentHealth',
  14: 'stat14', // guess: health-cost basis (Zac)
  16: 'stat16', // guess: missing health (Olaf W)
  18: 'stat18', // guess: life steal (Ambessa R)
  29: 'lethality',
  31: 'attackRange',
  34: 'healShieldPower', // runes: Glacial Augment SlowZoneCalc (wiki: "+ 9% per 10% heal and shield power")
};
export const STAT_FORMULA: Record<number, string> = { 0: 'total', 1: 'base', 2: 'bonus' };

export function statKey(stat = 0, formula = 0): string {
  const s = STAT_ENUM[stat];
  const f = STAT_FORMULA[formula] ?? `formula${formula}`;
  return `${s ?? 'stat#' + stat}:${f}`;
}

export interface Value {
  base: number[]; // per champion level 1..18
  ratios: Record<string, number[]>;
  opaque: string[];
  /** whole value is multiplied by (1 + critK x critChance x (critDamage - 1)) */
  critK?: number;
}
export interface CalcResult {
  melee: Value;
  ranged: Value | null;
  percent: boolean;
  conditional?: string;
}
export interface Ctx {
  dataValue(name: string): number | undefined;
  effect?(idx: number): number | undefined;
  cross?(sourceObject: string, name: string): number | undefined;
  calcs: Record<string, any>;
}

const fill = (x: number) => Array(LEVELS).fill(x) as number[];
const zero = (): Value => ({ base: fill(0), ratios: {}, opaque: [] });
const num = (x: number): Value => ({ base: fill(x), ratios: {}, opaque: [] });
const opaque = (msg: string): Value => ({ base: fill(0), ratios: {}, opaque: [msg] });
const isPure = (v: Value) => Object.keys(v.ratios).length === 0 && v.opaque.length === 0 && !v.critK;
const isConst = (arr: number[]) => arr.every((x) => Math.abs(x - arr[0]) < 1e-9);
const allZero = (arr: number[]) => arr.every((x) => Math.abs(x) < 1e-9);

function add(a: Value, b: Value): Value {
  const aZero = isPure(a) && allZero(a.base);
  const bZero = isPure(b) && allZero(b.base);
  if (aZero) return b;
  if (bZero) return a;
  if ((a.critK ?? 0) !== (b.critK ?? 0)) return opaque(`sum of differently crit-scaled values: (${describe(a)}) + (${describe(b)})`);
  const out: Value = { base: a.base.map((x, i) => x + b.base[i]), ratios: {}, opaque: [...a.opaque, ...b.opaque] };
  if (a.critK) out.critK = a.critK;
  for (const src of [a.ratios, b.ratios])
    for (const [k, v] of Object.entries(src)) out.ratios[k] = out.ratios[k] ? out.ratios[k].map((x, i) => x + v[i]) : [...v];
  return out;
}
const onlyKeys = (v: Value, keys: string[]) => v.opaque.length === 0 && !v.critK && Object.keys(v.ratios).every((k) => keys.includes(k));

function mul(a: Value, b: Value): Value {
  if (!isPure(a) && isPure(b)) return mul(b, a);
  if (isPure(a)) {
    const out: Value = { base: b.base.map((x, i) => x * a.base[i]), ratios: {}, opaque: [] };
    for (const [k, v] of Object.entries(b.ratios)) out.ratios[k] = v.map((x, i) => x * a.base[i]);
    if (b.opaque.length) out.opaque = b.opaque.map((o) => `(${describeBase(a.base)}) * ${o}`);
    if (b.critK) out.critK = b.critK;
    return out;
  }
  // (k x critChance) x (critDamage - 1)  ->  k x critBonus
  for (const [x, y] of [[a, b], [b, a]] as const) {
    const xCc = onlyKeys(x, ['critChance:total']) && allZero(x.base) && Object.keys(x.ratios).length === 1;
    const yCd = onlyKeys(y, ['critDamage:total']) && Object.keys(y.ratios).length === 1 && y.base.every((v) => Math.abs(v + 1) < 1e-6) && y.ratios['critDamage:total'].every((v) => Math.abs(v - 1) < 1e-6);
    if (xCc && yCd) return { base: fill(0), ratios: { critBonus: [...x.ratios['critChance:total']] }, opaque: [] };
  }
  // (c + k x critBonus) x X  ->  c x X, critK = k / c
  for (const [x, y] of [[a, b], [b, a]] as const) {
    if (onlyKeys(x, ['critBonus']) && x.ratios.critBonus && !allZero(x.base) && isConst(x.base) && isConst(x.ratios.critBonus) && !y.critK && !('critBonus' in y.ratios)) {
      const c = x.base[0];
      const out = mul(num(c), y);
      out.critK = x.ratios.critBonus[0] / c;
      return out;
    }
  }
  return opaque(`product of two scalings: (${describe(a)}) * (${describe(b)})`);
}

export function evalPart(p: any, ctx: Ctx, depth = 0): Value {
  if (!p || depth > 12) return zero();
  const t = p.__type;
  const dv = (name: string): Value => {
    const v = ctx.dataValue(name);
    if (v === undefined) return opaque(`dataValue(${name})?`);
    return num(v);
  };
  switch (t) {
    case 'NumberCalculationPart':
      return num(p.mNumber ?? 0);
    case 'NamedDataValueCalculationPart':
      return dv(p.mDataValue);
    case 'EffectValueCalculationPart': {
      const v = ctx.effect ? ctx.effect(p.mEffectIndex ?? 1) : undefined;
      return v === undefined ? opaque(`effect(${p.mEffectIndex})`) : num(v);
    }
    case 'StatByCoefficientCalculationPart':
      return { base: fill(0), ratios: { [statKey(p.mStat, p.mStatFormula)]: fill(p.mCoefficient ?? 0) }, opaque: [] };
    case 'StatByNamedDataValueCalculationPart': {
      const c = dv(p.mDataValue);
      if (!isPure(c)) return c;
      return { base: fill(0), ratios: { [statKey(p.mStat, p.mStatFormula)]: c.base }, opaque: [] };
    }
    case 'StatBySubPartCalculationPart': {
      const c = evalPart(p.mSubpart, ctx, depth + 1);
      if (!isPure(c)) return mul({ base: fill(0), ratios: { [statKey(p.mStat, p.mStatFormula)]: fill(1) }, opaque: [] }, c);
      return { base: fill(0), ratios: { [statKey(p.mStat, p.mStatFormula)]: c.base }, opaque: [] };
    }
    case 'AbilityResourceByCoefficientCalculationPart':
      return { base: fill(0), ratios: { [`resource:${STAT_FORMULA[p.mStatFormula ?? 0]}`]: fill(p.mCoefficient ?? 0) }, opaque: [] };
    case 'BuffCounterByCoefficientCalculationPart':
      return { base: fill(0), ratios: { [`buffStacks(${p.mBuffName})`]: fill(p.mCoefficient ?? 0) }, opaque: [] };
    case 'BuffCounterByNamedDataValueCalculationPart': {
      const c = dv(p.mDataValue);
      return { base: fill(0), ratios: { [`buffStacks(${p.mBuffName})`]: c.base }, opaque: c.opaque };
    }
    case 'ByItemEpicnessCountCalculationPart':
      return { base: fill(0), ratios: { [`ownedItems(epicness=${p.epicness})`]: fill(p.Coefficient ?? 1) }, opaque: [] };
    case 'ByCharLevelBreakpointsCalculationPart': {
      // value(1) = mLevel1Value; each level-up adds the current per-level bonus
      // (mInitialBonusPerLevel until a breakpoint replaces it); mAdditionalBonusAtThisLevel is a one-off.
      const base: number[] = [];
      let cur = p.mLevel1Value ?? 0;
      let per = p.mInitialBonusPerLevel ?? 0;
      const bps = (p.mBreakpoints || []).slice().sort((a: any, b: any) => (a.mLevel ?? 1) - (b.mLevel ?? 1));
      for (let lvl = 1; lvl <= LEVELS; lvl++) {
        for (const bp of bps) {
          if ((bp.mLevel ?? 1) === lvl) {
            if (bp.mBonusPerLevelAtAndAfter !== undefined) per = bp.mBonusPerLevelAtAndAfter;
            if (bp.mAdditionalBonusAtThisLevel !== undefined) cur += bp.mAdditionalBonusAtThisLevel;
          }
        }
        if (lvl > 1) cur += per;
        base.push(cur);
      }
      return { base, ratios: {}, opaque: [] };
    }
    case 'ByCharLevelInterpolationCalculationPart': {
      // linear in level; with mScaleByStatProgressionMultiplier the step follows the champion stat growth curve
      // (level L: (L-1) x (0.7025 + 0.0175 x (L-1)), which reaches 17 at level 18)
      const s = p.mStartValue ?? 0;
      const e = p.mEndValue ?? 0;
      const f = (i: number) => (p.mScaleByStatProgressionMultiplier ? (i * (0.7025 + 0.0175 * i)) / 17 : i / (LEVELS - 1));
      return { base: Array.from({ length: LEVELS }, (_, i) => s + (e - s) * f(i)), ratios: {}, opaque: [] };
    }
    case 'ByCharLevelFormulaCalculationPart': {
      // values[0] is a level-0 placeholder; values[n] = champion level n.
      const vals = p.values || p.mValues || [];
      return { base: Array.from({ length: LEVELS }, (_, i) => vals[i + 1] ?? vals[vals.length - 1] ?? 0), ratios: {}, opaque: [] };
    }
    case '{ee18a47b}': {
      // linear interpolation by champion level between two named data values
      const st = dv(p.StartDataValue);
      const en = dv(p.EndDataValue);
      if (!isPure(st) || !isPure(en)) return opaque('level interpolation of unknown data values');
      return { base: Array.from({ length: LEVELS }, (_, i) => st.base[0] + ((en.base[0] - st.base[0]) * i) / (LEVELS - 1)), ratios: {}, opaque: [] };
    }
    case '{b22609db}': {
      // named base + named per-level bonus
      const b0 = dv(p['{91d404a5}']);
      const per = dv(p['{b2cd0eb0}']);
      if (!isPure(b0) || !isPure(per)) return opaque('per-level by unknown data values');
      return { base: Array.from({ length: LEVELS }, (_, i) => b0.base[0] + per.base[0] * i), ratios: {}, opaque: [] };
    }
    case '{4ce08984}': {
      // ByCharLevelBreakpoints whose numbers come from named data values
      const g = (name: string | undefined) => (name === undefined ? 0 : ctx.dataValue(name) ?? 0);
      const base: number[] = [];
      let cur = g(p['{91d404a5}']);
      let per = g(p['{bbd778a2}']);
      const bps = (p['{9823b29a}'] || []).slice().sort((a: any, b: any) => (a.level ?? 1) - (b.level ?? 1));
      for (let lvl = 1; lvl <= LEVELS; lvl++) {
        for (const bp of bps)
          if ((bp.level ?? 1) === lvl) {
            if (bp['{b0d8b2ac}'] !== undefined) per = g(bp['{b0d8b2ac}']);
            if (bp['{ae9b464d}'] !== undefined) cur += g(bp['{ae9b464d}']);
          }
        if (lvl > 1) cur += per;
        base.push(cur);
      }
      return { base, ratios: {}, opaque: [] };
    }
    case 'CooldownMultiplierCalculationPart':
      return { base: fill(0), ratios: { cooldownMultiplier: fill(1) }, opaque: [] };
    case '{9e9e2e5c}': {
      const v = ctx.cross ? ctx.cross(p.SourceObject ?? '', p.DataValue ?? '') : undefined;
      if (v === undefined) return opaque(`cross-spell data value ${String(p.SourceObject).split('/').pop()}.${p.DataValue}`);
      return num(v);
    }
    case 'ProductOfSubPartsCalculationPart':
      return mul(evalPart(p.mPart1, ctx, depth + 1), evalPart(p.mPart2, ctx, depth + 1));
    case 'SumOfSubPartsCalculationPart':
      return (p.mSubparts || []).map((x: any) => evalPart(x, ctx, depth + 1)).reduce(add, zero());
    case 'ClampSubPartsCalculationPart': {
      const v: Value = (p.mSubparts || []).map((x: any) => evalPart(x, ctx, depth + 1)).reduce(add, zero());
      if (isPure(v)) return { base: v.base.map((x) => Math.min(p.mCeiling ?? Infinity, Math.max(p.mFloor ?? -Infinity, x))), ratios: {}, opaque: [] };
      return opaque(`clamp of a scaling value: clamp(${describe(v)}, ${p.mFloor ?? '-inf'}, ${p.mCeiling ?? 'inf'})`);
    }
    case '{f3cbe7b2}': // reference to another calculation by key
      return evalCalc(ctx.calcs[p.mSpellCalculationKey] ?? ctx.calcs[binHash(p.mSpellCalculationKey || '')], ctx, depth + 1).melee;
    default:
      return opaque(`unknown part type ${t}`);
  }
}

export function evalCalc(calc: any, ctx: Ctx, depth = 0): CalcResult {
  if (!calc || depth > 12) return { melee: opaque('reference to a calculation that is not in this spell'), ranged: null, percent: false };
  const t = calc.__type;
  if (t === 'GameCalculation' || t === '{e9a3c91d}') {
    let v: Value = (calc.mFormulaParts || []).map((p: any) => evalPart(p, ctx, depth + 1)).reduce(add, zero());
    if (calc.mMultiplier) v = mul(evalPart(calc.mMultiplier, ctx, depth + 1), v);
    let ranged: Value | null = null;
    if (calc.mRangedMultiplier) ranged = mul(evalPart(calc.mRangedMultiplier, ctx, depth + 1), v);
    return { melee: v, ranged, percent: !!calc.mDisplayAsPercent };
  }
  if (t === 'GameCalculationModified') {
    const inner = evalCalc(ctx.calcs[calc.mModifiedGameCalculation], ctx, depth + 1);
    const m = calc.mMultiplier ? evalPart(calc.mMultiplier, ctx, depth + 1) : num(1);
    return { melee: mul(m, inner.melee), ranged: inner.ranged ? mul(m, inner.ranged) : null, percent: inner.percent || !!calc.mDisplayAsPercent };
  }
  if (t === 'GameCalculationConditional') {
    const def = evalCalc(ctx.calcs[calc.mDefaultGameCalculation], ctx, depth + 1);
    const cond = evalCalc(ctx.calcs[calc.mConditionalGameCalculation], ctx, depth + 1);
    const req = calc.mConditionalCalculationRequirements?.__type;
    if (req === 'IsRangedCastRequirement') return { melee: def.melee, ranged: cond.melee, percent: def.percent };
    if (req === 'IsMeleeCastRequirement') return { melee: cond.melee, ranged: def.melee, percent: def.percent };
    return { ...def, conditional: `alt when ${req}: ${describe(cond.melee)}` };
  }
  return { melee: opaque(`unknown calculation type ${t}`), ranged: null, percent: false };
}

const fmt = (x: number) => String(r(x, 4));
function describeBase(arr: number[]): string {
  if (isConst(arr)) return fmt(arr[0]);
  return `${fmt(arr[0])}-${fmt(arr[LEVELS - 1])}(lvl)`;
}
export function describe(v: Value): string {
  const bits: string[] = [];
  const hasBase = v.base.some((x) => Math.abs(x) > 1e-9);
  if (hasBase || (Object.keys(v.ratios).length === 0 && v.opaque.length === 0)) bits.push(describeBase(v.base));
  for (const [k, c] of Object.entries(v.ratios)) bits.push(`${describeBase(c)} x ${k}`);
  for (const o of v.opaque) bits.push(`[${o}]`);
  return bits.join(' + ') + (v.critK ? ` {crit x${fmt(v.critK)}}` : '');
}
