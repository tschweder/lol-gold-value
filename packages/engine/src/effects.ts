// Effect evaluators (SPEC §6.4, §7): one rule per effect type. Each returns the change in offense (ΔO) and
// defense (ΔE) it causes for the champion at the evaluation point, any stat gold / utility gold, and the
// human-readable derivation (`steps`).

import { CONSTANTS } from './constants.ts';
import { availabilityOf, castsInFight, rotate } from './rotation.ts';
import type { Mods, RotationResult } from './rotation.ts';
import { holderHealthPercent, ratioStatValue, statTotals, withStat } from './stats.ts';
import type { StatBag, StatKey } from './stat-keys.ts';
import { STAT_LABELS } from './stat-keys.ts';
import type { AbilitySlot, ChampionKit } from './kit-types.ts';
import type { Amount, Effect, Num, Ramp, Requires, Stage, Trigger, Tunable } from './model-types.ts';
import type { Scenario, Step } from './types.ts';

export interface StatPricing { gold: number; fit: number; price: number; cross: number; /** set when the fit is an assumption rather than a model result (the out-of-fight mana floor) */ note?: string }

/** Everything an evaluator needs about "where" the effect is valued. */
export interface EvalPoint {
  kit: ChampionKit;
  S: Scenario;
  /** Bonus stats at the evaluation point (loadout or build, including the item's own stats and stat grants). */
  bag: StatBag;
  /** Same point before `statAmp` effects were applied (what a "total AP" amplifier multiplies). */
  preAmpBag: StatBag;
  r: RotationResult;
  /** Denominators ΔO and ΔE are measured against (roster-average offense / effective health; see CONSTANTS.NORMALISATION). */
  O0: number;
  E0: number;
  GPO: number;
  GPE: number;
  /** A typical ally (median champion of the roster at the standard loadout) for ally-directed effects:
   *  fight health, and the roster-mean share of a champion's damage that is attacks / abilities / physical / ... */
  ally: { rawHealth: number; damageShare?: Partial<Record<'all' | 'attacks' | 'abilities' | 'physical' | 'magic' | 'crits' | 'ultimate', number>> };
  /** How much of a stat buff a typical ally can use: the roster-mean fit of that stat, 0..1 (1 when not given). */
  allyFit?(stat: StatKey): number;
  /** Reference for the ultimate's utility (Mods.utilityRef); passed on to every re-rotation. */
  utilityRef?: number;
  /** The champion's skill order in this preset (Mods.skillOrder); passed on to every re-rotation. */
  skillOrder?: AbilitySlot[];
  /** Explicit ability ranks (match analysis); passed on to every re-rotation. */
  ranks?: Record<AbilitySlot, number>;
  /** Damage-equivalents per point of health the kit gives to allies (Mods.allyHealWeight); passed on to every re-rotation. */
  allyHealWeight?: number;
  /**
   * Role weights of this champion for this item (release-fixlist D3): what the champion's offense / effective-health
   * gain is worth relative to the item's typical buyers. 1 = unweighted (generic mode, neutral playstyle).
   */
  roleO?: number;
  roleE?: number;
  /** Rotation at the sheet before ratio-based stat grants were added (what a "2% of max mana as AD" grant reads). */
  ratioBasis?: RotationResult;
  /** Champion-specific price of `amount` points of a stat (SPEC §6.3). */
  statGold(stat: StatKey, amount: number): StatPricing;
  /** Wiki / scenario price of a stat, fit 1 (used for stats granted to allies). */
  price(stat: StatKey): number;
  tunables: Record<string, Tunable> | undefined;
  tunableValues: Record<string, number> | undefined;
}

export interface EffectResult {
  gold: number;
  dO: number;                 // absolute change of O
  dE: number;                 // absolute change of E
  statGold: number;
  utilityGold: number;
  allyGold: number;
  steps: Step[];
  tunablesUsed: string[];
  /** Stats this effect adds to the holder's sheet (uptime-weighted), for build assembly. */
  granted?: StatBag;
}

const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

class Ctx {
  steps: Step[] = [];
  used = new Set<string>();
  pt: EvalPoint;
  constructor(pt: EvalPoint) { this.pt = pt; }
  step(label: string, value: number | string, unit?: string, formula?: string) {
    const s: Step = { label, value: typeof value === 'number' ? r2(value) : value };
    if (unit) s.unit = unit;
    if (formula) s.formula = formula;
    this.steps.push(s);
  }
  /** the holder's level (per-level Nums) */
  level(): number { return this.pt.r?.d?.level ?? this.pt.S?.level ?? 1; }
  num(n: Num | undefined, fallback = 0): number {
    if (n === undefined) return fallback;
    if (typeof n === 'number') return n;
    if (Array.isArray(n)) return n.length ? n[Math.min(n.length - 1, Math.max(0, Math.round(this.level()) - 1))] : fallback;
    if ('melee' in n) return this.num(this.pt.kit.attackType === 'ranged' ? n.ranged : n.melee, fallback);
    this.used.add(n.$t);
    const v = this.pt.tunableValues?.[n.$t];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    const t = this.pt.tunables?.[n.$t];
    return t ? tunableDefault(t, this.pt.S) : fallback;
  }
  /** Amount for the holder: level curve, melee / ranged split, ratios on the holder's stats, cap. */
  amount(a: Amount | Num | undefined, basis?: RotationResult): number {
    if (a === undefined) return 0;
    if (typeof a === 'number' || Array.isArray(a) || '$t' in a || 'melee' in a) return this.num(a as Num);
    const { r, kit, S } = this.pt;
    const d = (basis ?? r).d;
    const ranged = kit.attackType === 'ranged';
    const src = ranged && a.ranged !== undefined ? a.ranged : a.base;
    let v = 0;
    if (typeof src === 'number') v = src;
    else if (Array.isArray(src) && src.length) v = src[Math.min(src.length - 1, Math.max(0, d.level - 1))];
    for (const ratio of a.ratios ?? []) {
      const c = ranged && ratio.rangedCoeff !== undefined ? ratio.rangedCoeff : ratio.coeff;
      v += c * ratioStatValue(ratio.stat, d, S, kit);
    }
    if (a.cap !== undefined) v = Math.min(v, this.num(a.cap, Infinity));
    if (a.scale !== undefined) v *= this.num(a.scale, 1);
    return v;
  }
}

/**
 * An item model's amount for a holder with derived stats `d` in scenario `S` (level curve, melee / ranged split,
 * ratios, cap, scale, tunables) - the same resolution every effect evaluation uses. For the damage calculator.
 */
export function resolveAmount(a: Amount | Num | undefined, kit: ChampionKit, d: RotationResult['d'], S: Scenario,
  tunables: Record<string, Tunable> | undefined, tunableValues: Record<string, number> | undefined): { value: number; tunablesUsed: string[] } {
  const c = new Ctx({ kit, S, r: { d } as RotationResult, tunables, tunableValues } as unknown as EvalPoint);
  const value = c.amount(a);
  return { value, tunablesUsed: [...c.used] };
}
export function resolveNum(n: Num | undefined, fallback: number, kit: ChampionKit,
  tunables: Record<string, Tunable> | undefined, tunableValues: Record<string, number> | undefined, S?: Scenario): number {
  const c = new Ctx({ kit, S, tunables, tunableValues } as unknown as EvalPoint);
  return c.num(n, fallback);
}

const STAGES: readonly Stage[] = ['early', 'mid', 'late', 'full'];
/** The stage a scenario stands for: `Scenario.stage`, else the preset id's prefix ("late-tank" → late), else unknown. */
export function stageOf(S: Scenario | undefined): Stage | undefined {
  if (!S) return undefined;
  if (S.stage) return S.stage;
  const p = S.id.split('-')[0] as Stage;
  return STAGES.includes(p) ? p : undefined;
}
/** A tunable's default in this scenario: its `byStage` value for the scenario's stage, else `default`. */
export function tunableDefault(t: Tunable, S: Scenario | undefined): number {
  const st = t.byStage ? stageOf(S) : undefined;
  return st && t.byStage && typeof t.byStage[st] === 'number' ? t.byStage[st] : t.default;
}

/**
 * An effect's damage type for this holder: 'adaptive' (runes) is physical with more bonus attack damage than ability
 * power, magic with more ability power, the champion's adaptive type on a tie - the rule of adaptive force.
 */
export function resolveDamageType(t: 'physical' | 'magic' | 'true' | 'adaptive', kit: ChampionKit, d: { bonusAD: number; AP: number }): 'physical' | 'magic' | 'true' {
  if (t !== 'adaptive') return t;
  return d.bonusAD > d.AP ? 'physical' : d.AP > d.bonusAD ? 'magic' : kit.adaptive === 'magic' ? 'magic' : 'physical';
}

/** True when the champion's kit has a heal or shield for an ally (any ability or the passive). */
export function kitHasAllyHealOrShield(kit: ChampionKit): boolean {
  const ally = (parts: ChampionKit['abilities']['Q']['parts']) => parts.some((p) => p.kind !== 'damage' && p.recipient === 'ally');
  return ally(kit.abilities.Q.parts) || ally(kit.abilities.W.parts) || ally(kit.abilities.E.parts) || ally(kit.abilities.R.parts) || ally(kit.passive?.parts ?? []);
}

/** Why a champion does not meet an effect's `requires`, or undefined when it does. */
export function unmetRequirement(req: Requires | undefined, kit: ChampionKit): string | undefined {
  if (!req) return undefined;
  if (req.usesMana !== undefined && req.usesMana !== kit.usesMana) return req.usesMana ? `${kit.name} does not use mana` : `${kit.name} uses mana`;
  if (req.attackType && req.attackType !== kit.attackType) return `${req.attackType} champions only - ${kit.name} is ${kit.attackType}`;
  if (req.allyHealOrShield !== undefined && req.allyHealOrShield !== kitHasAllyHealOrShield(kit)) return req.allyHealOrShield ? `${kit.name} has no heal or shield for an ally` : `${kit.name} heals or shields allies`;
  const flag = (want: boolean | undefined, has: boolean | undefined, yes: string, no: string) =>
    want === undefined || has === undefined || want === has ? undefined : want ? `${kit.name} ${no}` : `${kit.name} ${yes}`;
  return flag(req.hasImmobilize, kitHasImmobilize(kit), 'immobilises', 'has no immobilising crowd control')
    ?? flag(req.hasSelfShield, kitHasSelfShield(kit), 'shields itself', 'has no shield of its own')
    ?? flag(req.hasDash, kitHasDash(kit), 'dashes', 'has no dash or blink');
}

/** Game crowd control that stops movement (the kits' `cc` vocabulary). */
const IMMOBILIZING: ReadonlySet<string> = new Set(['stun', 'root', 'knockup', 'knockback', 'pull', 'suppression', 'charm', 'fear', 'taunt', 'sleep', 'polymorph']);
const SLOTS = ['Q', 'W', 'E', 'R'] as const;
/** The kit immobilises: ChampionKit.hasImmobilize, else any ability's `cc`; undefined when the kit data does not say. */
export function kitHasImmobilize(kit: ChampionKit): boolean | undefined {
  if (kit.hasImmobilize !== undefined) return kit.hasImmobilize;
  if (SLOTS.some((s) => kit.abilities[s].cc !== undefined)) return SLOTS.some((s) => (kit.abilities[s].cc ?? []).some((x) => IMMOBILIZING.has(x)));
  return undefined;
}
/** An ability immobilises (its `cc`); undefined when the kit data does not say. */
export function abilityImmobilizes(kit: ChampionKit, slot: 'Q' | 'W' | 'E' | 'R'): boolean | undefined {
  const cc = kit.abilities[slot].cc;
  // kits with the flags leave `cc` out on abilities without crowd control
  if (cc === undefined) return kit.hasImmobilize !== undefined ? false : undefined;
  return cc.some((x) => IMMOBILIZING.has(x));
}
/** The kit shields itself: ChampionKit.hasSelfShield, else the abilities' flags, else its own shield parts. */
export function kitHasSelfShield(kit: ChampionKit): boolean {
  if (kit.hasSelfShield !== undefined) return kit.hasSelfShield;
  if (SLOTS.some((s) => kit.abilities[s].selfShield !== undefined)) return SLOTS.some((s) => !!kit.abilities[s].selfShield);
  const own = (parts: ChampionKit['abilities']['Q']['parts']) => parts.some((p) => p.kind === 'shield' && (p.recipient === undefined || p.recipient === 'self'));
  return SLOTS.some((s) => own(kit.abilities[s].parts)) || own(kit.passive?.parts ?? []);
}
/** The kit dashes or blinks; undefined when the kit data does not say. */
export function kitHasDash(kit: ChampionKit): boolean | undefined {
  if (kit.hasDash !== undefined) return kit.hasDash;
  if (SLOTS.some((s) => kit.abilities[s].dash !== undefined)) return SLOTS.some((s) => { const x = kit.abilities[s].dash; return x === 'dash' || x === 'blink'; });
  return undefined;
}

/**
 * Uses per fight of something on a cooldown, by the same rule as an ability: the share of fights in which it is ready
 * (fightInterval ÷ (fightInterval + cooldown)) × the expected uses inside one fight, 1 + 1 ÷ (e^(cooldown ÷ fight) − 1).
 */
export function cooldownCount(cooldown: number, S: Scenario): number {
  if (!(cooldown > 0)) return Infinity;
  return availabilityOf(cooldown, Math.max(S.fightInterval, S.fightDuration)) * castsInFight(cooldown, S.fightDuration);
}

interface TriggerCount { n: number; targets: number; text: string }

export function triggerCount(trigger: Trigger, c: Ctx): TriggerCount {
  const { r, S, kit } = c.pt;
  const T = S.fightDuration;
  const cdOf = (x: Num | undefined) => (x === undefined ? 0 : c.num(x));
  switch (trigger.kind) {
    case 'always':
      return { n: 1, targets: 1, text: 'once per fight' };
    case 'oncePerFight': {
      const n = trigger.times === undefined ? 1 : c.num(trigger.times, 1);
      return { n, targets: 1, text: n === 1 ? 'once per fight' : `${r2(n)} times per fight` };
    }
    case 'onHit': {
      const every = trigger.everyN ?? 1;
      return { n: r.onHitApplications / every, targets: 1, text: `${r1(r.onHitApplications)} on-hit attacks per fight${every > 1 ? ` ÷ ${every}` : ''}` };
    }
    case 'onAbilityHit': {
      const targets = trigger.perTarget ? (trigger.perCast ? r.avgCastTargets : r.avgAbilityTargets) : 1;
      let n = trigger.perCast ? r.damagingCasts : r.abilityHits;
      let text = trigger.perCast ? `${r1(n)} damaging ability casts per fight` : `${r1(n)} damaging ability hits per fight (damage over time: one per second)`;
      const cd = cdOf(trigger.cooldown);
      if (cd) {
        const cap = cooldownCount(cd, S);
        if (cap < n) { n = cap; text += `, limited to ${r1(cap)} by the ${r1(cd)} s cooldown`; }
      }
      return { n, targets, text };
    }
    case 'spellblade': {
      // An ability cast empowers the next attack. With casts and attacks in no particular order, an attack follows a
      // cast (rather than another attack) with probability casts ÷ (casts + attacks): attacks × casts ÷ (attacks + casts)
      // procs. That is below min(casts, attacks), which would assume every cast is woven perfectly.
      const cd = cdOf(trigger.cooldown);
      const cap = cooldownCount(cd, S);
      const woven = r.casts + r.attacks > 0 ? r.attacks * r.casts / (r.attacks + r.casts) : 0;
      const n = Math.min(woven, cap);
      return { n, targets: 1, text: `${r1(r.attacks)} attacks × ${r1(r.casts)} ability casts ÷ (${r1(r.attacks)} + ${r1(r.casts)}) = ${r2(woven)} attacks that follow a cast${cap < woven ? `, limited to ${r1(cap)} by the ${r1(cd)} s cooldown` : ''}` };
    }
    case 'energized': {
      const perAttack = CONSTANTS.ENERGIZED_STACKS_PER_ATTACK + (trigger.extraStacksPerAttack ?? 0);
      const fromAttacks = (r.attacks / T) * perAttack;
      const fromMoving = r.d.moveSpeed * CONSTANTS.MOVING_SHARE / CONSTANTS.ENERGIZED_UNITS_PER_STACK;
      const n = Math.min(r.attacks, 1 + T * (fromAttacks + fromMoving) / CONSTANTS.ENERGIZED_MAX_STACKS);
      return { n, targets: 1, text: `charged at fight start + ${r1(fromAttacks)} stacks/s from attacks + ${r1(fromMoving)} stacks/s from moving, 100 stacks per proc` };
    }
    case 'onUltimate': {
      const R = kit.abilities.R;
      const use = r.abilities.R;
      if (use.rank <= 0) return { n: 0, targets: 1, text: 'no ultimate at this level' };
      if (trigger.requiresDamage && !use.damaging) return { n: 0, targets: 1, text: 'the ultimate deals no damage' };
      if (R.parts.length === 0 && !((R.utilityShare ?? 0) > 0)) return { n: 0, targets: 1, text: 'the kit gives the ultimate no effect of its own (a form swap or a passive): not counted as a cast' };
      // On cast, gated by availability. A toggle is switched on once per fight.
      let n = R.isToggle ? 1 : use.availability * castsInFight(Math.max(CONSTANTS.MIN_CAST_INTERVAL, use.cooldown), T);
      let text = R.isToggle ? 'a toggle ultimate: switched on once per fight' : `${r2(n)} ultimate casts per fight (ready in ${Math.round(use.availability * 100)}% of fights)`;
      const cd = cdOf(trigger.cooldown);
      if (cd) { const cap = cooldownCount(cd, S); if (cap < n) { n = cap; text += `, limited to ${r2(cap)} by the ${r1(cd)} s cooldown`; } }
      return { n, targets: Math.max(1, use.targets), text };
    }
    case 'onImmobilize': {
      let n = CONSTANTS.IMMOBILIZE_PER_FIGHT[kit.archetype] ?? 1;
      const cd = cdOf(trigger.cooldown);
      if (cd) n = Math.min(n, cooldownCount(cd, S));
      return { n, targets: 1, text: `${r1(n)} immobilising effects per fight (archetype estimate: ${kit.archetype})${cd ? `, ${r1(cd)} s cooldown` : ''}` };
    }
    case 'onTakeDamage': {
      let n = CONSTANTS.HITS_TAKEN_PER_SECOND * T;
      let text = `${r1(n)} hits taken per fight`;
      const cd = cdOf(trigger.cooldown);
      if (cd) { n = Math.min(n, cooldownCount(cd, S)); text = `${r2(n)} per fight (${r1(cd)} s cooldown, a fight every ${S.fightInterval} s on average)`; }
      return { n, targets: 1, text };
    }
    case 'periodic': {
      const cd = c.num(trigger.cooldown);
      const n = cooldownCount(cd, S);
      return { n: Number.isFinite(n) ? n : 1, targets: 1, text: `${r2(Number.isFinite(n) ? n : 1)} per fight (${r1(cd)} s cooldown, a fight every ${S.fightInterval} s on average: ready in ${Math.round(100 * availabilityOf(cd, Math.max(S.fightInterval, T)))}% of fights)` };
    }
    case 'perSecond': {
      const up = c.num(trigger.uptime, 1);
      return { n: T * up, targets: 1, text: `${T} s fight × ${Math.round(up * 100)}% uptime` };
    }
    case 'afterHits': {
      // The hits-th separate hit on a champion: qualifying hits ÷ hits per fight, limited by the cooldown - or, with a
      // charge-up, by the procs the fight has time for: at chargeUp, chargeUp + cooldown, … (the charge starts over each fight).
      const hits = Math.max(1, trigger.hits);
      const q = trigger.from === 'attacks' ? r.attacks : r.attacks + r.damagingCasts;
      let n = q / hits;
      let text = `${r1(q)} ${trigger.from === 'attacks' ? 'basic attacks' : 'basic attacks and damaging ability casts'} per fight${hits > 1 ? ` ÷ ${hits} hits` : ''}`;
      const cd = cdOf(trigger.cooldown);
      if (trigger.chargeUp !== undefined && trigger.chargeUp > 0) {
        const cap = T < trigger.chargeUp ? 0 : (cd > 0 ? Math.floor((T - trigger.chargeUp) / cd + 1e-9) + 1 : Infinity);
        if (cap < n) { n = cap; text += `, limited to ${r2(cap)} by the ${r1(trigger.chargeUp)} s charge${cd > 0 ? ` and the ${r1(cd)} s cooldown` : ''} in a ${T} s fight (charge at ${r1(trigger.chargeUp)} s${cd > 0 ? `, then every ${r1(cd)} s` : ''})`; }
      } else if (cd) {
        const cap = cooldownCount(cd, S);
        if (cap < n) { n = cap; text += `, limited to ${r2(cap)} by the ${r1(cd)} s cooldown (a fight every ${S.fightInterval} s on average)`; }
      }
      return { n, targets: 1, text };
    }
    case 'firstAttacksAfterCooldown': {
      const cd = c.num(trigger.cooldown);
      const cycles = cooldownCount(cd, S);
      const want = trigger.attacks * (Number.isFinite(cycles) ? cycles : 1);
      const n = Math.min(r.attacks, want);
      return { n, targets: 1, text: `the first ${trigger.attacks} attacks after each ${r1(cd)} s cooldown: ${trigger.attacks} × ${r2(cycles)} times per fight${want > r.attacks ? `, at most the ${r1(r.attacks)} attacks of the fight` : ''}` };
    }
    case 'atFullStacks': {
      const f = fullStackHits(trigger.ramp, trigger.on, r);
      return { n: f.after, targets: 1, text: `${r1(f.after)} of ${r1(f.total)} ${trigger.on === 'attacks' ? 'attacks' : 'attacks and damaging casts'} per fight at full stacks (${trigger.ramp.stacks} stacks need ${r1(f.toFill)} of them)` };
    }
    case 'lifeline': {
      // Used in the first fight in which it is ready AND the holder drops low: chance × I ÷ (I + chance × cooldown).
      const I = Math.max(S.fightInterval, T);
      const chance = Math.max(0, Math.min(1, c.num(trigger.chance, 0.5)));
      const cd = cdOf(trigger.cooldown);
      const n = availabilityOf(cd, I, chance);
      return { n, targets: 1, text: `triggers in ${Math.round(chance * 100)}% of the fights in which it is ready; ${r1(cd)} s cooldown, a fight every ${I} s on average: ${r2(chance)} × ${I} ÷ (${I} + ${r2(chance)} × ${r1(cd)})` };
    }
  }
}

/** Stacks one hit adds to a ramp (per-source rates or one per hitsPerStack hits): for attacks and for damaging casts. */
export function rampRates(ramp: Ramp): { attack: number; ability: number } {
  if (ramp.perAttack !== undefined || ramp.perAbility !== undefined) return { attack: ramp.perAttack ?? 0, ability: ramp.perAbility ?? 0 };
  const per = 1 / Math.max(1e-9, ramp.hitsPerStack ?? 1);
  return { attack: per, ability: ramp.hits === 'attacks' ? 0 : per };
}
/** Qualifying hits of a fight, how many of them it takes to fill the ramp, and how many come after it is full. */
export function fullStackHits(ramp: Ramp, on: 'attacks' | 'attacksOrAbilities', r: RotationResult): { total: number; toFill: number; after: number } {
  const rate = rampRates(ramp);
  const total = on === 'attacks' ? r.attacks : r.attacks + r.damagingCasts;
  // stacks per qualifying hit on average (the fight's mix of attacks and casts)
  const mixAbility = ramp.hits === 'physicalHits' ? 0 : r.damagingCasts;
  const gained = r.attacks * rate.attack + mixAbility * rate.ability;
  const hitsAll = r.attacks + (rate.ability > 0 ? mixAbility : 0);
  const perHit = hitsAll > 0 ? gained / hitsAll : 0;
  const toFill = perHit > 0 ? ramp.stacks / perHit : Infinity;
  // the share of the fight's stacking hits that land at full stacks; the carrying hits are spread evenly among them
  const frac = hitsAll > 0 && Number.isFinite(toFill) ? Math.max(0, 1 - toFill / hitsAll) : 0;
  const after = total * frac;
  return { total, toFill: Number.isFinite(toFill) ? toFill : 0, after: Math.min(total, after) };
}

/** Share of the fight the HOLDER's health is inside a window: exact at Scenario.holderHealthPercent, else spread evenly around the average. */
export function holderWindowShare(S: Scenario, below?: number, above?: number, kit?: Pick<ChampionKit, 'archetype' | 'attackType'>): number {
  if (S.holderHealthPercent !== undefined) {
    const h = S.holderHealthPercent;
    return (below === undefined || h < below) && (above === undefined || h > above) ? 1 : 0;
  }
  return healthWindowShare({ ...S, target: { ...S.target, avgHealthPercent: holderHealthPercent(S, kit) } }, below, above);
}

/** Share of the fight's damage dealt while the target's health is inside a window, with health uniformly spread around the scenario average. */
export function healthWindowShare(S: Scenario, below?: number, above?: number): number {
  const avg = Math.max(1, Math.min(99, S.target.avgHealthPercent));
  const lo = avg <= 50 ? 0 : 2 * avg - 100;
  const hi = avg <= 50 ? 2 * avg : 100;
  const a = Math.max(lo, above ?? 0);
  const b = Math.min(hi, below ?? 100);
  return Math.max(0, b - a) / (hi - lo);
}

function mitigationFor(type: 'physical' | 'magic' | 'true', r: RotationResult): number {
  return type === 'physical' ? r.physicalMult : type === 'magic' ? r.magicMult : 1;
}

function reRotate(pt: EvalPoint, bag: StatBag, mods?: Mods): RotationResult {
  if (pt.utilityRef === undefined && pt.allyHealWeight === undefined && pt.skillOrder === undefined && pt.ranks === undefined) return rotate(pt.kit, pt.S.level, bag, pt.S, mods);
  const base: Mods = { ...mods };
  if (pt.ranks !== undefined) base.ranks = pt.ranks;
  if (pt.skillOrder !== undefined) base.skillOrder = pt.skillOrder;
  if (pt.utilityRef !== undefined) base.utilityRef = pt.utilityRef;
  if (pt.allyHealWeight !== undefined) base.allyHealWeight = pt.allyHealWeight;
  return rotate(pt.kit, pt.S.level, bag, pt.S, base);
}

/** Average share of full stacks over the holder's hits (model-types.ts `Ramp`). */
export function rampShare(ramp: Ramp, r: RotationResult): { share: number; hits: number } {
  let hits = r.attacks;
  if (ramp.hits === 'attacksOrAbilities') hits += r.damagingCasts;
  else if (ramp.hits === 'physicalHits') {
    let phys = 0, all = 0;
    for (const c of r.components) if (c.kind === 'ability') { all += c.dealt; if (c.damageType === 'physical') phys += c.dealt; }
    hits += r.damagingCasts * (all > 0 ? phys / all : 0);
  }
  // stacks gained in the fight: one per hitsPerStack hits, or per source (perAttack / perAbility)
  const n = ramp.perAttack !== undefined || ramp.perAbility !== undefined
    ? r.attacks * (ramp.perAttack ?? 0) + (ramp.hits === 'attacks' ? 0 : r.damagingCasts) * (ramp.perAbility ?? 0)
    : hits / Math.max(1e-9, ramp.hitsPerStack ?? 1);
  const H = Math.max(1e-9, ramp.stacks);
  const share = n <= 0 ? 0 : n <= H ? n / (2 * H) : (n - H / 2) / n;
  return { share, hits };
}

type AmpScope = 'all' | 'attacks' | 'abilities' | 'physical' | 'magic' | 'crits' | 'ultimate';
/** Fallback shares of a typical ally's damage when the evaluation point does not carry the roster's. */
const DEFAULT_ALLY_DAMAGE_SHARE: Record<AmpScope, number> = { all: 1, attacks: 0.4, abilities: 0.6, physical: 0.5, magic: 0.5, crits: 0.1, ultimate: 0.2 };

// ---------------------------------------------------------------- evaluators

export function evaluateEffect(effect: Effect, pt: EvalPoint): EffectResult {
  const c = new Ctx(pt);
  const { r, S } = pt;
  const T = S.fightDuration;
  let dO = 0, dE = 0, statGold = 0, utilityGold = 0, allyGold = 0;
  let granted: StatBag | undefined;
  const who = effect.beneficiary ?? 'self';
  const selfShare = who === 'ally' || who === 'oneAlly' ? 0 : 1;
  const allies = who === 'self' ? 0 : who === 'oneAlly' ? 1 : S.alliesAffected;
  const allyText = who === 'oneAlly' ? 'one ally' : `${allies} allies`;
  const hsp = 1 + r.d.healShieldPower;
  const allyFit = (stat: StatKey) => Math.max(0, Math.min(1, pt.allyFit ? pt.allyFit(stat) : 1));

  const unmet = unmetRequirement(effect.requires, pt.kit);
  if (!unmet && effect.requires) {
    const unknown = [effect.requires.hasImmobilize !== undefined && kitHasImmobilize(pt.kit) === undefined ? 'immobilises' : '', effect.requires.hasDash !== undefined && kitHasDash(pt.kit) === undefined ? 'dashes' : ''].filter(Boolean);
    if (unknown.length) c.step('Condition', 'assumed met', undefined, `the kit data does not say whether ${pt.kit.name} ${unknown.join(' or ')}`);
  }
  if (unmet) {
    c.step('Requires', unmet);
    c.step('Gold value', 0, 'g');
    return { gold: 0, dO: 0, dE: 0, statGold: 0, utilityGold: 0, allyGold: 0, steps: c.steps, tunablesUsed: collectTunables(effect) };
  }

  switch (effect.type) {
    case 'ignored':
      c.step('Not valued', effect.reason);
      break;

    case 'utility': {
      const est = c.num(effect.estimateGold);
      const applies = !effect.appliesTo || effect.appliesTo === 'both' || effect.appliesTo === pt.kit.attackType;
      utilityGold = applies ? est : 0;
      c.step('Estimate', est, 'g', effect.rationale);
      if (!applies) c.step('Applies to', `${effect.appliesTo} champions only - ${pt.kit.name} is ${pt.kit.attackType}`);
      break;
    }

    case 'gold': {
      const perMinute = c.num(effect.perMinute);
      const flat = c.num(effect.flat);
      utilityGold = perMinute * S.minutesHeld + flat;
      if (perMinute) c.step('Gold income', perMinute * S.minutesHeld, 'g', `${r2(perMinute)} g per minute × ${S.minutesHeld} minutes held`);
      if (flat) c.step('Flat gold', flat, 'g');
      break;
    }

    case 'stat': {
      const uptime = c.num(effect.uptime, 1);
      let stacks = 1;
      let rampText: string | undefined;
      if (effect.stacks?.ramp) {
        const rs = rampShare(effect.stacks.ramp, r);
        stacks = effect.stacks.ramp.stacks * rs.share;
        rampText = `${r2(stacks)} of ${effect.stacks.ramp.stacks} stacks on average over ${r1(rs.hits)} hits`;
      } else if (effect.stacks) stacks = c.num(effect.stacks.average);
      granted = {};
      const list: { stat: StatKey; per: number; note?: string }[] = [];
      for (const k in effect.stats) list.push({ stat: k as StatKey, per: c.amount(effect.stats[k as StatKey], pt.ratioBasis) });
      if (effect.adaptiveForce !== undefined) {
        const force = c.amount(effect.adaptiveForce, pt.ratioBasis);
        const d = r.d;
        const physical = d.bonusAD > d.AP ? true : d.AP > d.bonusAD ? false : pt.kit.adaptive !== 'magic';
        list.push(physical
          ? { stat: 'attackDamage', per: force * CONSTANTS.ADAPTIVE_AD_PER_POINT, note: `${r2(force)} adaptive force × ${CONSTANTS.ADAPTIVE_AD_PER_POINT} (more bonus attack damage than ability power)` }
          : { stat: 'abilityPower', per: force, note: `${r2(force)} adaptive force (more ability power than bonus attack damage)` });
      }
      for (const { stat, per, note } of list) {
        const amount = per * stacks * uptime;
        const parts = [note ?? `${r2(per)}`];
        if (effect.stacks) parts.push(rampText ?? `${r2(stacks)} stacks${effect.stacks.max !== undefined ? ` (max ${effect.stacks.max})` : ''}`);
        if (uptime !== 1) parts.push(`${Math.round(uptime * 100)}% uptime`);
        c.step(`${STAT_LABELS[stat]} granted`, amount, undefined, parts.join(' × '));
        const combat = effect.combatOnly && (stat === 'moveSpeedFlat' || stat === 'moveSpeedPercent') ? CONSTANTS.COMBAT_MOVE_SPEED_FACTOR : 1;
        const combatText = combat !== 1 ? ` × ${combat} (in-combat only: no map movement)` : '';
        if (selfShare) {
          granted[stat] = (granted[stat] ?? 0) + amount;
          const p = pt.statGold(stat, amount);
          statGold += p.gold * combat;
          c.step(`${STAT_LABELS[stat]} value`, p.gold * combat, 'g', `${r2(amount)} × ${r2(p.price)} g × fit ${r2(p.fit)}${p.cross ? ` + ${r1(p.cross)} g cross-channel` : ''}${combatText}${p.note ? ` (${p.note})` : ''}`);
        }
        if (allies) {
          const f = allyFit(stat);
          const g = amount * pt.price(stat) * f * allies * combat;
          allyGold += g;
          c.step(`${STAT_LABELS[stat]} for allies`, g, 'g', `${r2(amount)} × ${r2(pt.price(stat))} g × ${r2(f)} (how much of it a typical ally can use) × ${allyText}${combatText}`);
        }
      }
      break;
    }

    case 'statAmp': {
      const pct = c.num(effect.percent);
      const up = c.num(effect.uptime, 1);
      const totals = statTotals(effect.stat, rotateDerived(pt), pt.preAmpBag);
      const basis = effect.scope === 'total' ? totals.total : totals.bonus;
      const amount = basis * pct / 100 * up;
      granted = { [effect.stat]: amount };
      const p = pt.statGold(effect.stat, amount);
      statGold = p.gold;
      c.step(`${effect.scope === 'total' ? 'Total' : 'Bonus'} ${STAT_LABELS[effect.stat]} before the amplifier`, basis);
      c.step(`${STAT_LABELS[effect.stat]} granted`, amount, undefined, `${r1(basis)} × ${r2(pct)}%${up !== 1 ? ` × ${Math.round(up * 100)}% uptime` : ''}`);
      c.step('Value', p.gold, 'g', `${r2(amount)} × ${r2(p.price)} g × fit ${r2(p.fit)}${p.cross ? ` + ${r1(p.cross)} g cross-channel` : ''}`);
      break;
    }

    case 'damage': {
      const tc = triggerCount(effect.trigger, c);
      let per = c.amount(effect.amount);
      c.step('Triggers', tc.n, 'per fight', tc.text);
      const amountText = `flat and ratio part at level ${r.d.level}${pt.kit.attackType === 'ranged' ? ' (ranged)' : ' (melee)'}`;
      if (effect.targetHealth) {
        const ranged = pt.kit.attackType === 'ranged';
        const coeff = ranged && effect.targetHealth.rangedCoeff !== undefined ? effect.targetHealth.rangedCoeff : effect.targetHealth.coeff;
        const hp = ratioStatValue(effect.targetHealth.stat, r.d, S);
        const extra = coeff * hp;
        c.step('Target health part', extra, undefined, `${r2(coeff * 100)}% × ${Math.round(hp)} (${effect.targetHealth.stat === 'targetMaxHealth' ? 'target max health' : effect.targetHealth.stat === 'targetCurrentHealth' ? `current health at ${S.target.avgHealthPercent}% average` : `missing health at ${S.target.avgHealthPercent}% average`})`);
        per += extra;
      }
      if (effect.missingHealthAmp !== undefined) {
        const amp = c.num(effect.missingHealthAmp);
        const missing = 1 - S.target.avgHealthPercent / 100;
        per *= 1 + amp * missing;
        c.step('Missing-health scaling', 1 + amp * missing, '×', `1 + ${r2(amp)} × ${Math.round(missing * 100)}% average missing health`);
      }
      if (effect.canCrit) {
        const f = 1 + r.d.critChance * (r.d.critMultiplier - 1);
        per *= f;
        c.step('Expected crit multiplier', f, '×');
      }
      c.step('Damage per trigger before mitigation', per, undefined, amountText);
      let n = tc.n;
      if (effect.onlyBelowTargetHealthPercent !== undefined || effect.onlyAboveTargetHealthPercent !== undefined) {
        // Health is spread evenly around the scenario's average: the target passes through the window in every fight
        // or in none (healthWindowShare > 0).
        const share = healthWindowShare(S, effect.onlyBelowTargetHealthPercent, effect.onlyAboveTargetHealthPercent);
        const reached = share > 0 ? 1 : 0;
        n *= reached;
        c.step('Health window', reached ? 'reached' : 'not reached', undefined, `only while the target is ${effect.onlyBelowTargetHealthPercent !== undefined ? `below ${effect.onlyBelowTargetHealthPercent}%` : ''}${effect.onlyBelowTargetHealthPercent !== undefined && effect.onlyAboveTargetHealthPercent !== undefined ? ' and ' : ''}${effect.onlyAboveTargetHealthPercent !== undefined ? `above ${effect.onlyAboveTargetHealthPercent}%` : ''} health; with health spread evenly around ${S.target.avgHealthPercent}% the fight ${reached ? 'passes through it' : 'never gets there'}`);
      }
      if (effect.duration && effect.duration > 0) {
        // The amount is the total over `duration`; re-applying it cannot burn longer than the fight lasts.
        const maxFull = T / effect.duration;
        if (n > maxFull) { n = maxFull; c.step('Burn uptime cap', n, 'full burns per fight', `${T} s fight ÷ ${effect.duration} s burn`); }
      }
      // Enemies hit by an ITEM's area effect count in full (S.targetsHit; Cleave and Runaan's bolts: the enemies other
      // than the one attacked). The half weight for secondary targets (SECONDARY_TARGET_WEIGHT) applies to the
      // champion's own area abilities only: the audit reviewed the item convention and left it unchanged (model.md §12).
      let targets = Math.max(tc.targets, effect.aoe ? S.targetsHit : 1);
      if (effect.secondaryTargetsOnly) targets = Math.max(0, S.targetsHit - 1);
      if (effect.maxTargets !== undefined) targets = Math.min(targets, effect.maxTargets);
      const dt = resolveDamageType(effect.damageType, pt.kit, r.d);
      const mit = mitigationFor(dt, r);
      dO = per * n * targets * mit;
      if (targets !== 1) c.step('Enemies hit', targets, undefined, effect.secondaryTargetsOnly ? `only enemies other than the primary target: ${S.targetsHit} enemies in the area − 1` : undefined);
      c.step(`Mitigation (${dt}${effect.damageType === 'adaptive' ? ', adaptive' : ''})`, mit, '×', dt === 'true' ? 'true damage' : `target ${dt === 'physical' ? `armor ${S.target.armor}` : `magic resist ${S.target.magicResist}`} after the holder's penetration`);
      c.step('Damage added per fight', dO, undefined, `${r1(per)} × ${r2(n)} × ${r2(targets)} × ${r3(mit)}`);
      break;
    }

    case 'damageAmp': {
      const rawPct = c.amount(effect.percent);
      const pct = Math.max(0, rawPct);          // an amplifier never goes below zero (Giant Slayer against a target with little bonus health)
      if (rawPct < 0) c.step('Amplifier', 0, '%', `the formula gives ${r2(rawPct)}%: no bonus against this target`);
      const uptime = c.num(effect.uptime, 1);
      let matched = 0;
      for (const comp of r.components) {
        switch (effect.appliesTo) {
          case 'all': matched += comp.dealt; break;
          case 'attacks': if (comp.kind === 'attack') matched += comp.dealt; break;
          case 'abilities': if (comp.kind === 'ability') matched += comp.dealt; break;
          case 'physical': if (comp.damageType === 'physical') matched += comp.dealt; break;
          case 'magic': if (comp.damageType === 'magic') matched += comp.dealt; break;
          case 'crits': matched += comp.critDealt; break;
          case 'ultimate': if (comp.isUltimate) matched += comp.dealt; break;
        }
      }
      const window = effect.onlyBelowTargetHealthPercent !== undefined || effect.onlyAboveTargetHealthPercent !== undefined
        ? healthWindowShare(S, effect.onlyBelowTargetHealthPercent, effect.onlyAboveTargetHealthPercent) : 1;
      c.step(`Damage it applies to (${effect.appliesTo})`, matched, 'per fight', `${Math.round(100 * matched / Math.max(r.damage, 1e-9))}% of the champion's damage`);
      if (window !== 1) c.step('Share of the fight inside the health window', window * 100, '%', `target health spread evenly around ${S.target.avgHealthPercent}%`);
      if (selfShare) {
        dO = matched * pct / 100 * uptime * window;
        c.step('Damage added per fight', dO, undefined, `${r1(matched)} × ${r2(pct)}% × ${Math.round(uptime * 100)}% uptime${window !== 1 ? ` × ${r2(window)}` : ''}`);
      }
      if (allies) {
        // A typical ally: the amplifier applies to the matching share of their damage (roster mean).
        const share = pt.ally.damageShare?.[effect.appliesTo] ?? DEFAULT_ALLY_DAMAGE_SHARE[effect.appliesTo];
        allyGold = pct * uptime * window * share * pt.GPO * allies;
        c.step('Value for allies', allyGold, 'g', `${r2(pct * uptime * window)}% more damage × ${Math.round(share * 100)}% of a typical ally's damage is "${effect.appliesTo}" × ${r1(pt.GPO)} g per 1% offense × ${allyText}`);
      }
      break;
    }

    case 'penetration': {
      let amount = c.amount(effect.amount);
      if (effect.ramp) {
        const rs = rampShare(effect.ramp, r);
        c.step('Stacks', rs.share * 100, '% of full stacks on average', `${effect.ramp.stacks} stacks, one per ${effect.ramp.hitsPerStack ?? 1} ${effect.ramp.hits === 'attacks' ? 'attack' : effect.ramp.hits === 'attacksOrAbilities' ? 'attack or ability cast' : 'physical hit'}(s); ${r1(rs.hits)} hits in the fight, each hit sees the stacks applied before it`);
        amount *= rs.share;
      }
      const uptime = c.num(effect.uptime, 1);
      let bag = pt.bag;
      const mods: Mods = {};
      let typeIsPhysical = true;
      switch (effect.kind) {
        case 'lethality': bag = withStat(bag, 'lethality', amount); break;
        case 'armorPenPercent': bag = withStat(bag, 'armorPenPercent', amount); break;
        case 'magicPenFlat': bag = withStat(bag, 'magicPenFlat', amount); typeIsPhysical = false; break;
        case 'magicPenPercent': bag = withStat(bag, 'magicPenPercent', amount); typeIsPhysical = false; break;
        case 'armorShredPercent': mods.armorShredPercent = amount; break;
        case 'armorShredFlat': mods.armorShredFlat = amount; break;
        case 'mrShredPercent': mods.mrShredPercent = amount; typeIsPhysical = false; break;
        case 'mrShredFlat': mods.mrShredFlat = amount; typeIsPhysical = false; break;
      }
      const r2nd = reRotate(pt, bag, mods);
      const before = typeIsPhysical ? r.physicalMult : r.magicMult;
      const after = typeIsPhysical ? r2nd.physicalMult : r2nd.magicMult;
      dO = (r2nd.O - r.O) * uptime;
      dE = (r2nd.E - r.E) * uptime;
      c.step('Amount', amount, undefined, effect.kind);
      c.step(`${typeIsPhysical ? 'Physical' : 'Magic'} damage multiplier`, `${r3(before)} → ${r3(after)}`, undefined, `target ${typeIsPhysical ? `armor ${S.target.armor}` : `magic resist ${S.target.magicResist}`}; order: flat reduction, % reduction, % penetration, flat penetration`);
      c.step('Damage added per fight', dO, undefined, `(O with − O without) × ${Math.round(uptime * 100)}% uptime`);
      if (effect.sharedWithAllies && S.alliesAffected > 0) {
        const gainPct = (after / before - 1) * 100 * CONSTANTS.ALLY_DAMAGE_ON_TARGET * CONSTANTS.ALLY_DAMAGE_TYPE_SHARE * uptime;
        allyGold = gainPct * pt.GPO * S.alliesAffected;
        c.step('Value for allies', allyGold, 'g', `${r2(gainPct)}% more ally damage (${CONSTANTS.ALLY_DAMAGE_TYPE_SHARE * 100}% of it is ${typeIsPhysical ? 'physical' : 'magic'}, ${CONSTANTS.ALLY_DAMAGE_ON_TARGET * 100}% lands on the debuffed target) × ${r1(pt.GPO)} g × ${S.alliesAffected} allies`);
      }
      break;
    }

    case 'heal':
    case 'shield': {
      let total: number;
      if (effect.type === 'heal' && effect.percentOfDamageDealt !== undefined) {
        const pct = c.num(effect.percentOfDamageDealt);
        total = r.damage * pct / 100;
        c.step('Healing per fight', total, undefined, `${r2(pct)}% of ${Math.round(r.damage)} damage dealt`);
        if (effect.trigger.kind === 'atFullStacks') {
          // only the damage dealt once the stacks are full (the share of the fight's hits made at full stacks)
          const f = fullStackHits(effect.trigger.ramp, effect.trigger.on, r);
          const share = f.total > 0 ? f.after / f.total : 0;
          total *= share;
          c.step('At full stacks', share * 100, '% of the hits', `${r1(f.after)} of ${r1(f.total)} hits come after the ${effect.trigger.ramp.stacks} stacks are full`);
        }
      } else {
        const tc = triggerCount(effect.trigger, c);
        const per = c.amount(effect.amount);
        c.step('Triggers', tc.n, 'per fight', tc.text);
        c.step(`${effect.type === 'heal' ? 'Heal' : 'Shield'} per trigger`, per);
        total = per * tc.n;
      }
      if (effect.type === 'shield' && effect.duration !== undefined) {
        const f = Math.min(1, effect.duration / CONSTANTS.SHIELD_FULL_USE_SECONDS);
        if (f < 1) { total *= f; c.step('Short shield', f, '×', `${effect.duration} s shield; a shield needs about ${CONSTANTS.SHIELD_FULL_USE_SECONDS} s under fire to be fully used`); }
      }
      if (effect.effectiveness !== undefined) {
        const eff = Math.max(0, Math.min(1, c.num(effect.effectiveness, 1)));
        total *= eff;
        c.step('Share actually used', eff * 100, '%');
      }
      if (hsp !== 1) { total *= hsp; c.step('Heal and shield power', hsp, '×'); }
      if (selfShare) {
        dE = total * r.ehpMult;
        c.step('Effective health added', dE, undefined, `${Math.round(total)} health × ${r2(r.ehpMult)} (the holder's resistances against the incoming mix)`);
      }
      if (allies) {
        // One price for health given to an ally, whatever gives it (an item, the kit, heal and shield power): the health price.
        allyGold = total * pt.price('health') * allies;
        c.step('Value for allies', allyGold, 'g', `${Math.round(total)} health × ${r2(pt.price('health'))} g (the health price) × ${allyText}`);
      }
      break;
    }

    case 'healingGiven': {
      const pct = c.num(effect.percent);
      const up = c.num(effect.uptime, 1);
      const extra = r.allyHealShield * pct / 100 * up;
      dO = extra * r.allyHealWeight;
      c.step('Healing and shielding the kit gives to allies per fight', r.allyHealShield, 'health', 'heals and shields on the holder itself are not counted');
      c.step('Extra health for allies', extra, undefined, `× ${r2(pct)}%${up !== 1 ? ` × ${Math.round(up * 100)}%` : ''}`);
      c.step('As output', dO, undefined, `${Math.round(extra)} health × ${r2(r.allyHealWeight)} damage-equivalents per point (the rate at which health for an ally is worth the health price, ${r2(pt.price('health'))} g)`);
      break;
    }

    case 'damageReduction': {
      const uptime = c.num(effect.uptime, 1);
      const p = c.num(effect.percent) / 100;
      const inc = S.incoming;
      const A = CONSTANTS.ATTACK_SHARE_OF_PHYSICAL;
      let relGain = 0;
      if (p > 0) {
        // The reduction is active for `uptime` of the incoming damage: the damage taken over the fight falls by
        // p × uptime (NOT the effective health gain of a permanent reduction × uptime, which overstates it).
        const q = p * uptime;
        const m: NonNullable<Mods['incoming']> = {};
        switch (effect.appliesTo) {
          case 'all': m.physical = 1 - q; m.magic = 1 - q; m.true = 1 - q; break;
          case 'physical': m.physical = 1 - q; break;
          case 'magic': m.magic = 1 - q; break;
          case 'attacks': m.physical = 1 - q * A; break;
          case 'abilities': m.physical = 1 - q * (1 - A); m.magic = 1 - q; break;
        }
        const r2nd = reRotate(pt, pt.bag, { incoming: m });
        const gain = r2nd.E - r.E;
        relGain = r.E > 0 ? gain / r.E : 0;
        if (selfShare) dE += gain;
        c.step('Incoming damage reduced', p * 100, '%', `${effect.appliesTo}${effect.appliesTo === 'attacks' ? ` (${A * 100}% of incoming physical damage is basic attacks)` : ''}; mix ${inc.physical * 100}% physical / ${inc.magic * 100}% magic / ${inc.true * 100}% true`);
        c.step('Effective health added', gain, undefined, `damage of that kind × (1 − ${r2(p * 100)}% × ${Math.round(uptime * 100)}% uptime): E with − E without`);
      }
      if (effect.flatPerHit) {
        const flat = c.amount(effect.flatPerHit);
        const share = effect.appliesTo === 'all' ? 1 : effect.appliesTo === 'physical' ? inc.physical : effect.appliesTo === 'magic' ? inc.magic
          : effect.appliesTo === 'attacks' ? inc.physical * A : inc.physical * (1 - A) + inc.magic;
        const hits = CONSTANTS.HITS_TAKEN_PER_SECOND * T * share;
        const gain = flat * hits * r.ehpMult * uptime;
        if (selfShare) dE += gain;
        c.step('Flat reduction', gain, 'effective health', `${r1(flat)} per hit × ${r1(hits)} hits per fight × ${r2(r.ehpMult)} × ${Math.round(uptime * 100)}% uptime`);
      }
      if (allies) {
        const pctE = relGain * 100;
        allyGold = pctE * pt.GPE * allies;
        c.step('Value for allies', allyGold, 'g', `${r2(pctE)}% effective health × ${r1(pt.GPE)} g per 1% × ${allyText}`);
      }
      break;
    }

    case 'healingReceived': {
      const pct = c.num(effect.percent);
      const up = c.num(effect.uptime, 1);
      const external = c.num(effect.externalHealing, 0);
      const own = r.selfHealShield + r.vampHealing + r.d.healthRegenPerSecond * T;
      const extra = (own + external) * pct / 100 * up;
      dE = extra * r.ehpMult;
      c.step('Healing and shielding received per fight', own + external, undefined, `${Math.round(r.selfHealShield)} from own abilities + ${Math.round(r.vampHealing)} vamp + ${Math.round(r.d.healthRegenPerSecond * T)} regeneration${external ? ` + ${Math.round(external)} from allies and other sources` : ''}`);
      c.step('Extra health', extra, undefined, `× ${r2(pct)}%${up !== 1 ? ` × ${Math.round(up * 100)}% uptime` : ''}`);
      c.step('Effective health added', dE, undefined, `${Math.round(extra)} health × ${r2(r.ehpMult)}`);
      break;
    }

    case 'manaCost': {
      const pct = c.num(effect.percentMore);
      const up = c.num(effect.uptime, 1);
      if (!pt.kit.usesMana) { c.step('No cost', `${pt.kit.name} does not use mana`); break; }
      const r2nd = reRotate(pt, pt.bag, { manaCostMult: 1 + pct / 100 * up });
      dO = r2nd.O - r.O;
      dE = r2nd.E - r.E;
      c.step('Mana costs', `+${r2(pct * up)}%`, undefined, `${r2(pct)}% more${up !== 1 ? ` for ${Math.round(up * 100)}% of the fight` : ''}`);
      c.step('Mana the rotation wants', `${Math.round(r.manaNeed)} → ${Math.round(r2nd.manaNeed)}`, undefined, `a fight starts with 20% to 80% of the ${Math.round(r.d.mana)} mana pool plus what regenerates between fights`);
      c.step('Damage lost per fight', dO, undefined, 'O with the higher costs − O without (the least mana-efficient casts are dropped first)');
      break;
    }

    case 'cooldownRefund': {
      const tc = triggerCount(effect.trigger, c);
      const pct = c.amount(effect.percent) / 100;
      const seconds = c.num(effect.seconds);
      const I = Math.max(S.fightInterval, T);
      const rate: NonNullable<Mods['cooldownRate']> = {};
      const describe: string[] = [];
      const refundFor = (window: number) => (tc.n * tc.targets) / window;      // triggers per second of cooldown
      const R = pt.r.abilities.R;
      if (effect.ability === 'ultimate' || effect.ability === 'all') {
        const perSecond = refundFor(I);
        rate.ultimate = perSecond * pct + (seconds && R.cooldown > 0 ? perSecond * seconds / R.cooldown : 0);
        describe.push(`ultimate: ${r2(tc.n)} triggers per ${I} s between fights`);
      }
      if (effect.ability === 'basic' || effect.ability === 'all') {
        const perSecond = refundFor(T);
        // seconds-type refunds need a cooldown to become a fraction; use the mean basic cooldown in use
        const cds = (['Q', 'W', 'E'] as const).map((s) => pt.r.abilities[s]).filter((u) => u.rank > 0 && u.cooldown > 0).map((u) => u.cooldown);
        const meanCd = cds.length ? cds.reduce((s, x) => s + x, 0) / cds.length : 0;
        rate.basic = perSecond * pct + (seconds && meanCd > 0 ? perSecond * seconds / meanCd : 0);
        describe.push(`basic abilities: ${r2(tc.n)} triggers per ${T} s fight`);
      }
      const r2nd = reRotate(pt, pt.bag, { cooldownRate: rate });
      // Shorter cooldowns change which casts the rotation makes. It chooses them by damage plus the holder's own
      // healing at SELF_HEAL_CAST_WEIGHT damage per point of effective health, and by that measure a shorter cooldown
      // can never be worse. The refund is valued by the same measure, so its value is never negative.
      const damageGain = r2nd.O - r.O;
      const healGain = (r2nd.E - r.E) * CONSTANTS.SELF_HEAL_CAST_WEIGHT;
      dO = damageGain + healGain;
      c.step('Triggers', tc.n, 'per fight', tc.text);
      c.step('Refund per trigger', pct ? pct * 100 : seconds, pct ? '% of the cooldown' : 's');
      if (effect.ability !== 'basic') c.step('Ultimate cooldown', `${r1(r.abilities.R.cooldown)} s → ${r1(r2nd.abilities.R.cooldown)} s`, undefined, describe[0]);
      c.step('Damage added per fight', damageGain, undefined, 'O with the shorter cooldowns − O without');
      if (Math.abs(healGain) > 0.05) c.step('Own healing gained, as damage', healGain, undefined, `${r1(r2nd.E - r.E)} effective health × ${CONSTANTS.SELF_HEAL_CAST_WEIGHT} (the rate at which the rotation trades healing for damage)`);
      break;
    }

    case 'resource': {
      let tc = triggerCount(effect.trigger, c);
      if (effect.trigger.kind === 'perSecond') {
        // Mana supply is counted per fight cycle, so a per-second restore runs for the whole time between fights.
        const up = c.num(effect.trigger.uptime, 1);
        const I = Math.max(S.fightInterval, T);
        tc = { n: I * up, targets: 1, text: `${I} s between fights × ${Math.round(up * 100)}% uptime` };
      }
      const per = c.amount(effect.manaRestore);
      const eff = effect.effectiveness !== undefined ? Math.max(0, Math.min(1, c.num(effect.effectiveness, 1))) : 1;
      const mana = per * tc.n * eff;
      c.step('Mana restored', mana, 'per fight cycle', `${r1(per)} × ${r2(tc.n)} (${tc.text})${eff !== 1 ? ` × ${Math.round(eff * 100)}% useful` : ''}`);
      if (!pt.kit.usesMana) { c.step('No value', `${pt.kit.name} does not use mana`); break; }
      // Priced like the mana stat: a champion commits MANA_POOL_SHARE of the pool to a fight, so restoring M mana
      // per fight is what M ÷ share of maximum mana would provide.
      const equivalent = mana / CONSTANTS.MANA_POOL_SHARE;
      const p = pt.statGold('mana', equivalent);
      statGold = p.gold;
      c.step('Equivalent maximum mana', equivalent, undefined, `${r1(mana)} ÷ ${CONSTANTS.MANA_POOL_SHARE} (average share of the mana pool a fight starts with)`);
      c.step('Value', p.gold, 'g', `${r1(equivalent)} mana × ${r2(p.price)} g × fit ${r2(p.fit)}${p.cross ? ` + ${r1(p.cross)} g cross-channel` : ''}${p.note ? ` (${p.note})` : ''}`);
      if (allies) {
        const f = allyFit('mana');
        const g = equivalent * pt.price('mana') * f * allies;
        allyGold = g;
        c.step('Value for allies', g, 'g', `${r1(equivalent)} mana × ${r2(pt.price('mana'))} g × ${r2(f)} (how much of it a typical ally can use) × ${allyText}`);
      }
      break;
    }
  }

  // Effects whose whole value goes to allies but have no ally-specific rule: valued as if each ally were the holder.
  if (who !== 'self' && allyGold === 0 && (effect.type === 'damage' || effect.type === 'cooldownRefund' || effect.type === 'penetration')) {
    const selfGold = dO / pt.O0 * 100 * pt.GPO + dE / pt.E0 * 100 * pt.GPE;
    allyGold = selfGold * allies;
    c.step('Value for allies', allyGold, 'g', `valued as if ${who === 'oneAlly' ? 'the ally' : `each of ${allies} allies`} were the holder`);
    if (!selfShare) { dO = 0; dE = 0; }
  }
  if (!selfShare) { statGold = 0; }

  const roleO = pt.roleO ?? 1, roleE = pt.roleE ?? 1;
  // holder-health window (Last Stand, Absolute Focus): the share of the fight the holder's health is inside it
  if (effect.onlyBelowHolderHealthPercent !== undefined || effect.onlyAboveHolderHealthPercent !== undefined) {
    const w = holderWindowShare(S, effect.onlyBelowHolderHealthPercent, effect.onlyAboveHolderHealthPercent, pt.kit);
    dO *= w; dE *= w; statGold *= w; utilityGold *= w; allyGold *= w;
    if (granted) for (const k in granted) granted[k as StatKey] = (granted[k as StatKey] ?? 0) * w;
    const win = `${effect.onlyBelowHolderHealthPercent !== undefined ? `below ${effect.onlyBelowHolderHealthPercent}%` : ''}${effect.onlyBelowHolderHealthPercent !== undefined && effect.onlyAboveHolderHealthPercent !== undefined ? ' and ' : ''}${effect.onlyAboveHolderHealthPercent !== undefined ? `above ${effect.onlyAboveHolderHealthPercent}%` : ''}`;
    c.step('Holder health window', w * 100, '%', S.holderHealthPercent !== undefined ? `the holder is at ${S.holderHealthPercent}% health: ${w ? 'inside' : 'outside'} ${win}` : `share of the fight with the holder's health ${win}, health spread evenly around ${holderHealthPercent(S, pt.kit)}% (the assumption for a ${pt.kit.attackType} ${pt.kit.archetype}, CONSTANTS.HOLDER_AVG_HEALTH_BY_ROLE); the value above is scaled by it`);
  }
  const oPct = pt.O0 > 0 ? dO / pt.O0 * 100 : 0;
  const ePct = pt.E0 > 0 ? dE / pt.E0 * 100 : 0;
  let oGold = oPct * pt.GPO * roleO;
  let eGold = ePct * pt.GPE * roleE;
  if (allyGold && roleO !== 1) allyGold *= roleO;      // what the holder does for allies is part of its output
  if (dO !== 0) c.step('Offense gain', oPct, '%', `${r1(dO)} ÷ ${Math.round(pt.O0)} (reference offense) → × ${r1(pt.GPO)} g per 1%${roleO !== 1 ? ` × ${r2(roleO)} (playstyle)` : ''} = ${Math.round(oGold)} g`);
  if (dE !== 0) c.step('Effective-health gain', ePct, '%', `${r1(dE)} ÷ ${Math.round(pt.E0)} (reference effective health) → × ${r1(pt.GPE)} g per 1%${roleE !== 1 ? ` × ${r2(roleE)} (playstyle)` : ''} = ${Math.round(eGold)} g`);
  let gold = oGold + eGold + statGold + utilityGold + allyGold;
  // Only effects the model declares as costs may be worth less than nothing.
  if (!effect.isCost && gold < 0) {
    c.step('Floor', 0, 'g', `the formula gives ${Math.round(gold)} g; an effect that is not a declared cost is never worth less than nothing`);
    gold = 0; oGold = Math.max(0, oGold); eGold = Math.max(0, eGold); dO = Math.max(0, dO); dE = Math.max(0, dE);
  }
  if (effect.type !== 'ignored') c.step('Gold value', gold, 'g');

  const out: EffectResult = { gold, dO, dE, statGold, utilityGold, allyGold, steps: c.steps, tunablesUsed: [...c.used] };
  if (granted) out.granted = granted;
  return out;
}

function collectTunables(value: unknown, out: Set<string> = new Set()): string[] {
  const walk = (v: unknown) => {
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v)) { for (const x of v) walk(x); return; }
    const o = v as Record<string, unknown>;
    if (typeof o.$t === 'string') { out.add(o.$t); return; }
    for (const x of Object.values(o)) walk(x);
  };
  walk(value);
  return [...out];
}

function rotateDerived(pt: EvalPoint) {
  // Stat totals before amplifiers: the derived sheet of preAmpBag (cheap: no rotation needed beyond derive, but
  // re-using rotate keeps one code path; statAmp effects are rare).
  return reRotate(pt, pt.preAmpBag).d;
}

/** Flat stat grants of an effect (no pricing), used while assembling the stat sheet of a build. */
export function grantedStats(effect: Effect, pt: Omit<EvalPoint, 'statGold'> & { statGold?: EvalPoint['statGold'] }): StatBag {
  if (effect.type !== 'stat' && effect.type !== 'statAmp') return {};
  if ((effect.beneficiary ?? 'self') === 'ally' || effect.beneficiary === 'oneAlly') return {};
  const res = evaluateEffect(effect, { ...pt, statGold: () => ({ gold: 0, fit: 1, price: 0, cross: 0 }) } as EvalPoint);
  return res.granted ?? {};
}
