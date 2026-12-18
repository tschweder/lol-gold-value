// Evaluator for the "GameCalculation" structures found in League .bin data
// (items.cdtb.bin.json -> ItemData.mItemCalculations, and champion
// SpellObject.mSpell.mSpellCalculations). Produces a symbolic, per-level
// result instead of a single number so a valuation engine can plug in
// champion stats later.
//
// A Value is:
//   { base: number[LEVELS]            // flat part for champion level 1..LEVELS
//     ratios: { [key]: number[LEVELS] } // coefficient per scaling source
//     opaque: string[] }              // parts we could not model
import { r, binHash } from './util.mjs';

export const LEVELS = 18;

// Stat ids used by Stat*CalculationPart.mStat. These are NOT documented by
// Riot; the table was derived empirically in this session by matching ids to
// tooltip / wiki wording (see docs/research/data-sources.md, "mStat enum").
// `confidence` is 'verified' when at least one item or ability tooltip in the
// current patch pins the meaning unambiguously.
export const STAT_ENUM = {
  0: { key: 'abilityPower', label: 'AP', confidence: 'verified', evidence: 'Luden/Nashor/Lich Bane AP ratios; 2277 Meraki "% AP" votes over champion abilities' },
  1: { key: 'armor', label: 'Armor', confidence: 'verified', evidence: 'Thornmail bonus-armor ratio; champion "% armor" votes' },
  2: { key: 'attackDamage', label: 'AD', confidence: 'verified', evidence: 'Hydra/Sheen ratios; 427 "% AD" and 848 "% bonus AD" votes' },
  4: { key: 'attackSpeed', label: 'Attack Speed', confidence: 'verified', evidence: 'data value names AttackSpeedCoefficient / ASCoeff (Akshan E, Aphelios, Jhin passive)' },
  6: { key: 'magicResist', label: 'MR', confidence: 'verified', evidence: 'Protoplasm Harness (bonus armor + bonus MR); champion "% bonus magic resistance" votes' },
  7: { key: 'moveSpeed', label: 'Move Speed', confidence: 'verified', evidence: 'Swiftmarch MSAdaptiveRatio; DashSpeed calcs; Hecarim passive' },
  8: { key: 'critChance', label: 'Crit Chance', confidence: 'verified', evidence: 'Essence Reaver CritChanceMultiplier; Jhin passive; Caitlyn headshot' },
  9: { key: 'critDamage', label: 'Crit Damage', confidence: 'likely', evidence: 'calc/data value names CritDamageMod (Akshan R, Aphelios R, Lucian passive)' },
  10: { key: 'abilityHaste', label: 'Ability Haste', confidence: 'guess', evidence: 'single use: Jhin E AmmoRechargeRateTooltip' },
  12: { key: 'maxHealth', label: 'Max Health', confidence: 'verified', evidence: 'Warmog/Titanic/Sunfire ratios; "% maximum health" / "% bonus health" votes' },
  13: { key: 'currentHealth', label: 'Current Health', confidence: 'verified', evidence: 'Blade of the Ruined King on-hit' },
  14: { key: 'stat14(healthCostBasis?)', label: 'stat 14', confidence: 'guess', evidence: 'only Zac health-cost tooltips' },
  16: { key: 'stat16(missingHealth?)', label: 'stat 16', confidence: 'guess', evidence: 'only Olaf W shield calc' },
  18: { key: 'stat18(lifeSteal?)', label: 'stat 18', confidence: 'guess', evidence: 'only Ambessa R Omnivamp_LifeStealScaling' },
  29: { key: 'lethality', label: 'Lethality', confidence: 'verified', evidence: 'Bastionbreaker / Umbral Glaive / Axiom Arc "per Lethality" tooltips match wiki; Pyke' },
  31: { key: 'attackRange', label: 'Attack Range', confidence: 'verified', evidence: "Sterak's ChampRange melee/ranged split; Urgot range checks" },
};
export const STAT_FORMULA = { 0: 'total', 1: 'base', 2: 'bonus' };

export function statKey(stat = 0, formula = 0) {
  const s = STAT_ENUM[stat];
  const f = STAT_FORMULA[formula] ?? `formula${formula}`;
  return `${s ? s.key : 'stat#' + stat}:${f}`;
}

const fill = (x) => Array(LEVELS).fill(x);
const zero = () => ({ base: fill(0), ratios: {}, opaque: [] });
const num = (x) => ({ base: fill(x), ratios: {}, opaque: [] });
const isPure = (v) => Object.keys(v.ratios).length === 0 && v.opaque.length === 0;
const isConst = (arr) => arr.every((x) => Math.abs(x - arr[0]) < 1e-9);

function add(a, b) {
  const out = { base: a.base.map((x, i) => x + b.base[i]), ratios: {}, opaque: [...a.opaque, ...b.opaque] };
  for (const src of [a.ratios, b.ratios])
    for (const [k, v] of Object.entries(src)) out.ratios[k] = out.ratios[k] ? out.ratios[k].map((x, i) => x + v[i]) : [...v];
  return out;
}
function mul(a, b) {
  if (!isPure(a) && isPure(b)) return mul(b, a);
  if (isPure(a)) {
    const out = { base: b.base.map((x, i) => x * a.base[i]), ratios: {}, opaque: [] };
    for (const [k, v] of Object.entries(b.ratios)) out.ratios[k] = v.map((x, i) => x * a.base[i]);
    if (b.opaque.length) out.opaque = b.opaque.map((o) => `(${describeBase(a.base)}) * ${o}`);
    return out;
  }
  return { base: fill(0), ratios: {}, opaque: [`product of two scalings: (${describe(a)}) * (${describe(b)})`] };
}

// ctx: { dataValue(name) -> number|number[]|undefined, calcs: {name: calc}, rank?: number }
export function evalPart(p, ctx, depth = 0) {
  if (!p || depth > 12) return zero();
  const t = p.__type;
  const dv = (name) => {
    const v = ctx.dataValue(name);
    if (v === undefined) return { base: fill(0), ratios: {}, opaque: [`dataValue(${name})?`] };
    return num(v);
  };
  switch (t) {
    case 'NumberCalculationPart':
      return num(p.mNumber ?? 0);
    case 'NamedDataValueCalculationPart':
      return dv(p.mDataValue);
    case 'EffectValueCalculationPart': {
      const v = ctx.effect ? ctx.effect(p.mEffectIndex ?? 1) : undefined;
      return v === undefined ? { base: fill(0), ratios: {}, opaque: [`effect(${p.mEffectIndex})`] } : num(v);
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
      if (!isPure(c)) return { base: fill(0), ratios: {}, opaque: [`product of two scalings: ${statKey(p.mStat, p.mStatFormula)} * (${describe(c)})`] };
      return { base: fill(0), ratios: { [statKey(p.mStat, p.mStatFormula)]: c.base }, opaque: [] };
    }
    case 'AbilityResourceByCoefficientCalculationPart':
      return { base: fill(0), ratios: { [`resource(mana):${STAT_FORMULA[p.mStatFormula ?? 0]}`]: fill(p.mCoefficient ?? 0) }, opaque: [] };
    case 'BuffCounterByCoefficientCalculationPart':
      return { base: fill(0), ratios: { [`buffStacks(${p.mBuffName})`]: fill(p.mCoefficient ?? 0) }, opaque: [] };
    case 'BuffCounterByNamedDataValueCalculationPart': {
      const c = dv(p.mDataValue);
      return { base: fill(0), ratios: { [`buffStacks(${p.mBuffName})`]: c.base }, opaque: c.opaque };
    }
    case 'ByItemEpicnessCountCalculationPart':
      return { base: fill(0), ratios: { [`ownedItems(epicness=${p.epicness})`]: fill(p.Coefficient ?? 1) }, opaque: [] };
    case 'ByCharLevelBreakpointsCalculationPart': {
      // value(1) = mLevel1Value; each level-up adds the current per-level
      // bonus (mInitialBonusPerLevel until a breakpoint replaces it with
      // mBonusPerLevelAtAndAfter); mAdditionalBonusAtThisLevel is a one-off.
      const base = [];
      let cur = p.mLevel1Value ?? 0;
      let per = p.mInitialBonusPerLevel ?? 0;
      const bps = (p.mBreakpoints || []).slice().sort((a, b) => (a.mLevel ?? 1) - (b.mLevel ?? 1));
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
      const s = p.mStartValue ?? 0;
      const e = p.mEndValue ?? 0;
      return { base: Array.from({ length: LEVELS }, (_, i) => s + ((e - s) * i) / (LEVELS - 1)), ratios: {}, opaque: [] };
    }
    case 'ByCharLevelFormulaCalculationPart': {
      // values[0] is a level-0 placeholder; values[n] = champion level n (arrays hold 31 entries).
      const vals = p.values || p.mValues || [];
      return { base: Array.from({ length: LEVELS }, (_, i) => vals[i + 1] ?? vals[vals.length - 1] ?? 0), ratios: {}, opaque: [] };
    }
    case '{ee18a47b}': {
      // Hash-named part: linear interpolation by champion level between two named data values.
      const st = dv(p.StartDataValue);
      const en = dv(p.EndDataValue);
      if (!isPure(st) || !isPure(en)) return { base: fill(0), ratios: {}, opaque: ['level interpolation of unknown data values'] };
      return { base: Array.from({ length: LEVELS }, (_, i) => st.base[0] + ((en.base[0] - st.base[0]) * i) / (LEVELS - 1)), ratios: {}, opaque: [] };
    }
    case '{b22609db}': {
      // Hash-named part: named base + named per-level bonus.
      const b0 = dv(p['{91d404a5}']);
      const per = dv(p['{b2cd0eb0}']);
      if (!isPure(b0) || !isPure(per)) return { base: fill(0), ratios: {}, opaque: ['per-level by unknown data values'] };
      return { base: Array.from({ length: LEVELS }, (_, i) => b0.base[0] + per.base[0] * i), ratios: {}, opaque: [] };
    }
    case '{4ce08984}': {
      // Hash-named part: ByCharLevelBreakpoints whose numbers come from named data values.
      const g = (name) => (name === undefined ? 0 : (ctx.dataValue(name) ?? 0));
      const base = [];
      let cur = g(p['{91d404a5}']);
      let per = g(p['{bbd778a2}']);
      const bps = (p['{9823b29a}'] || []).slice().sort((a, b) => (a.level ?? 1) - (b.level ?? 1));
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
      // Multiplies by the holder's cooldown multiplier (100 / (100 + ability haste)).
      return { base: fill(0), ratios: { 'cooldownMultiplier(abilityHaste)': fill(1) }, opaque: [] };
    case '{9e9e2e5c}':
      return { base: fill(0), ratios: {}, opaque: [`cross-spell data value ${p.SourceObject?.split('/').pop()}.${p.DataValue}`] };
    case 'ProductOfSubPartsCalculationPart':
      return mul(evalPart(p.mPart1, ctx, depth + 1), evalPart(p.mPart2, ctx, depth + 1));
    case 'SumOfSubPartsCalculationPart':
      return (p.mSubparts || []).map((x) => evalPart(x, ctx, depth + 1)).reduce(add, zero());
    case 'ClampSubPartsCalculationPart': {
      const v = (p.mSubparts || []).map((x) => evalPart(x, ctx, depth + 1)).reduce(add, zero());
      if (isPure(v)) return { base: v.base.map((x) => Math.min(p.mCeiling ?? Infinity, Math.max(p.mFloor ?? -Infinity, x))), ratios: {}, opaque: [] };
      return { base: fill(0), ratios: {}, opaque: [`clamp of a scaling value: clamp(${describe(v)}, ${p.mFloor ?? '-inf'}, ${p.mCeiling ?? 'inf'})`] };
    }
    case '{f3cbe7b2}': // reference to another calculation by key
      return evalCalc(ctx.calcs[p.mSpellCalculationKey] ?? ctx.calcs[binHash(p.mSpellCalculationKey || '')], ctx, depth + 1).melee;
    default:
      return { base: fill(0), ratios: {}, opaque: [`unknown part type ${t}`] };
  }
}

// Returns { melee: Value, ranged: Value|null, percent: bool, conditional?: string }
export function evalCalc(calc, ctx, depth = 0) {
  const none = { melee: zero(), ranged: null, percent: false };
  if (!calc || depth > 12) return { ...none, melee: { base: fill(0), ratios: {}, opaque: ['reference to a calculation that is not in this spell'] } };
  const t = calc.__type;
  if (t === 'GameCalculation' || t === '{e9a3c91d}') {
    let v = (calc.mFormulaParts || []).map((p) => evalPart(p, ctx, depth + 1)).reduce(add, zero());
    if (calc.mMultiplier) v = mul(evalPart(calc.mMultiplier, ctx, depth + 1), v);
    let ranged = null;
    if (calc.mRangedMultiplier) ranged = mul(evalPart(calc.mRangedMultiplier, ctx, depth + 1), v);
    return { melee: v, ranged, percent: !!calc.mDisplayAsPercent, precision: calc.mPrecision };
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
    return { ...def, conditional: `alt when ${req}: ${describe(cond.melee, cond.percent)}` };
  }
  return { ...none, melee: { base: fill(0), ratios: {}, opaque: [`unknown calculation type ${t}`] } };
}

const fmt = (x) => String(r(x, 3));
function describeBase(arr, scale = 1) {
  if (isConst(arr)) return fmt(arr[0] * scale);
  return `${fmt(arr[0] * scale)}-${fmt(arr[LEVELS - 1] * scale)} (lvl 1-${LEVELS})`;
}
export function describe(v, percent = false) {
  const scale = percent ? 100 : 1;
  const bits = [];
  const hasBase = v.base.some((x) => Math.abs(x) > 1e-9);
  if (hasBase || (Object.keys(v.ratios).length === 0 && v.opaque.length === 0)) bits.push(describeBase(v.base, scale) + (percent ? '%' : ''));
  for (const [k, c] of Object.entries(v.ratios)) bits.push(`${describeBase(c, scale)}${percent ? '%' : ''} x ${k}`);
  for (const o of v.opaque) bits.push(`[${o}]`);
  return bits.join(' + ');
}

// Serialisable form of a Value.
export function toJson(v, percent = false) {
  const scale = percent ? 100 : 1;
  const lv = (arr) => (isConst(arr) ? r(arr[0] * scale) : { level1: r(arr[0] * scale), level18: r(arr[LEVELS - 1] * scale), byLevel: arr.map((x) => r(x * scale)) });
  const out = { flat: lv(v.base) };
  const ratios = Object.entries(v.ratios).map(([k, c]) => ({ per: k, coefficient: lv(c) }));
  if (ratios.length) out.ratios = ratios;
  if (v.opaque.length) out.unmodelled = v.opaque;
  if (percent) out.unit = 'percent';
  if (!isConst(v.base) || Object.values(v.ratios).some((c) => !isConst(c))) out.scalesWithLevel = true;
  return out;
}
export const valueIsConst = (v) => isPure(v) && isConst(v.base);
export const valueIsZero = (v) => isPure(v) && v.base.every((x) => Math.abs(x) < 1e-9);
