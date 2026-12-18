// Rotation model (SPEC §6.1): champion power functions O (offense) and E (defense).
//
//   O = expected post-mitigation damage to the scenario target(s) in one fight
//       + healing / shielding given to allies (1 HP = 1 damage)
//       + the utility of the ultimate (kits: utilityShare), as output
//   E = effective health against the scenario's incoming damage mix
//       + self healing, shields, regeneration and vamp over the fight (as effective health)
//
// Pure arithmetic, no allocation-heavy structures: it is evaluated tens of thousands of times per table.

import { CONSTANTS } from './constants.ts';
import { derive, ratioStatValue } from './stats.ts';
import type { Derived } from './stats.ts';
import type { StatBag } from './stat-keys.ts';
import type { AbilityKit, AbilitySlot, ChampionKit, EffectPart } from './kit-types.ts';
import type { Scenario } from './types.ts';

export type DamageType = 'physical' | 'magic' | 'true';
export type Source = 'autos' | 'Q' | 'W' | 'E' | 'R' | 'passive';

/** Modifiers that item passives apply on top of the stat sheet. All optional, all default to "nothing". */
export interface Mods {
  amp?: { all?: number; attacks?: number; abilities?: number; physical?: number; magic?: number; crits?: number; ultimate?: number };
  armorShredPercent?: number; armorShredFlat?: number; mrShredPercent?: number; mrShredFlat?: number;
  /** Extra cooldown progress per second of cooldown, as a fraction of the total cooldown: cd' = cd ÷ (1 + rate × cd). */
  cooldownRate?: { ultimate?: number; basic?: number };
  /** Extra mana available per fight. */
  extraMana?: number;
  /** Incoming damage multipliers (1 = unchanged) by type. */
  incoming?: { physical?: number; magic?: number; true?: number };
  /** Raw health gained in the fight from heals and shields. */
  extraSelfHealth?: number;
  /** Multiplier on every mana cost (Actualizer: 2 while it is active). */
  manaCostMult?: number;
  /**
   * What the utility of the ultimate (AbilityKit.utilityShare) is measured against: the champion's output at its
   * standard loadout without that utility. 0 switches the utility off; undefined = the output at this very stat sheet.
   */
  utilityRef?: number;
  /**
   * Damage-equivalents of one point of health healed or shielded on an ALLY by the champion's kit (release-fixlist D5).
   * The engine sets it so that such a point converts to gold at the health price; undefined = 1 (1 HP = 1 damage).
   */
  allyHealWeight?: number;
  /**
   * The order in which the three basic abilities are maxed. The engine sets it per champion and preset to the order that
   * gives the most in the champion's standard loadout (bestSkillOrder); undefined = the kit-only heuristic maxOrder.
   */
  skillOrder?: AbilitySlot[];
  /** Ability ranks to use instead of the skill order (match analysis: the ranks the player actually took). */
  ranks?: Record<AbilitySlot, number>;
}

export interface Component {
  source: Source;
  kind: 'attack' | 'ability';
  damageType: DamageType;
  isUltimate: boolean;
  /** Post-mitigation, post-amplification damage over the fight, all targets. */
  dealt: number;
  /** Part of `dealt` that comes from critical strikes (attacks only). */
  critDealt: number;
}

export interface AbilityUse {
  rank: number;
  cooldown: number;          // seconds, after haste and refunds
  casts: number;             // per fight, after availability and mana limiting
  activeSeconds: number;     // for toggles and per-second abilities
  availability: number;      // 1 for basic abilities and toggles; ultimate: fightInterval ÷ (fightInterval + cooldown)
  targets: number;           // enemies hit per cast, secondary targets at SECONDARY_TARGET_WEIGHT
  damaging: boolean;
}

export interface RotationResult {
  d: Derived;
  O: number;
  E: number;
  damage: number;                      // enemy damage part of O
  allyHealShield: number;              // health healed / shielded on allies by the kit (raw health; O counts it × allyHealWeight)
  allyHealWeight: number;              // damage-equivalents per point of that health
  utility: number;                     // output credited to the ultimate's utilityShare (part of O, not damage)
  bySource: Record<Source, number>;
  components: Component[];
  abilities: Record<AbilitySlot, AbilityUse>;
  attacks: number;                     // basic attacks landed per fight
  onHitApplications: number;           // attacks + ability casts that apply on-hit effects
  casts: number;                       // ability casts per fight (any ability)
  abilityHits: number;                 // damaging ability hit events per fight (per-second abilities tick once a second)
  damagingCasts: number;               // casts of abilities that damage an enemy (a damage-over-time ability counts once per cast)
  avgAbilityTargets: number;           // enemies hit by the average damaging ability hit
  avgCastTargets: number;              // enemies hit by the average damaging cast
  ultimateCasts: number;
  ultimateHits: number;                // damaging ultimate hit events
  castFactor: number;                  // 0..1 share of the wanted casts that were made (time and mana)
  manaFactor: number;                  // 0..1 mana spent ÷ mana the wanted rotation costs
  manaNeed: number; manaSupply: number; manaSpent: number;
  physicalMult: number; magicMult: number;   // damage multipliers against the target after penetration
  physicalDealt: number; attackDealt: number;
  ehpMult: number;                     // effective health per point of raw health
  rawHealth: number;                   // health + in-fight healing, shields, regen and vamp
  selfHealShield: number;
  vampHealing: number;
  healthSpent: number;                 // health paid for casts (AbilityKit.healthCost), already taken out of rawHealth
}

// ---------------------------------------------------------------- skill order

const rankCache = new WeakMap<ChampionKit, AbilitySlot[]>();

/** Basic abilities in max order: largest growth of base damage / healing first (ties: Q, W, E). */
export function maxOrder(kit: ChampionKit): AbilitySlot[] {
  let order = rankCache.get(kit);
  if (order) return order;
  const score = (a: AbilityKit): number => {
    let s = 0;
    const w = variantWeights(a.parts);
    a.parts.forEach((p, i) => {
      const n = p.base.length;
      const first = (p.base[0] ?? 0) * partHits(p, 0), last = (p.base[n - 1] ?? 0) * partHits(p, Math.max(0, n - 1));
      const seconds = p.perSecond ? (p.duration ?? CONSTANTS_LOCAL.PER_SECOND_DEFAULT_DURATION) : 1;
      s += Math.max(0, last - first) * seconds * (p.hitShare ?? 1) * w[i];
    });
    const cd = a.cooldown[a.cooldown.length - 1] ?? 10;
    return s / Math.max(cd, 2);
  };
  const slots: AbilitySlot[] = ['Q', 'W', 'E'];
  order = slots.map((s, i) => ({ s, v: score(kit.abilities[s]), i })).sort((a, b) => b.v - a.v || a.i - b.i).map((x) => x.s);
  rankCache.set(kit, order);
  return order;
}

const ORDERS: AbilitySlot[][] = [['Q', 'W', 'E'], ['Q', 'E', 'W'], ['W', 'Q', 'E'], ['W', 'E', 'Q'], ['E', 'Q', 'W'], ['E', 'W', 'Q']];
/**
 * The max order a player would choose: of the six orders, the one with the largest output × effective health for this
 * champion at this level and stat sheet (the engine passes the standard loadout). The kit-only heuristic wins ties,
 * so a kit whose ranks do not matter keeps a stable order. The ultimate's utility is left out of the comparison
 * (it does not depend on the basic abilities' ranks).
 */
export function bestSkillOrder(kit: ChampionKit, level: number, bag: StatBag, S: Scenario, mods?: Mods): AbilitySlot[] {
  const first = maxOrder(kit);
  let best = first, bestV = -Infinity;
  for (const o of [first, ...ORDERS.filter((x) => x.join('') !== first.join(''))]) {
    const r = rotate(kit, level, bag, S, { ...mods, utilityRef: 0, skillOrder: o });
    const v = r.O * r.E;
    if (v > bestV * (1 + 1e-9)) { best = o; bestV = v; }
  }
  return best;
}

const CONSTANTS_LOCAL = {
  /** A per-second part without a duration (and not a toggle) is assumed to run this long per cast. */
  PER_SECOND_DEFAULT_DURATION: 2.5,
};

/** Ability ranks at a champion level: R at 6 / 11 / 16, one point in each basic ability first, then max in `maxOrder`. */
export function abilityRanks(kit: ChampionKit, level: number, skillOrder?: AbilitySlot[]): Record<AbilitySlot, number> {
  const R = kit.abilities.R;
  const rR = Math.min(R.maxRank, level >= 16 ? 3 : level >= 11 ? 2 : level >= 6 ? 1 : 0);
  let points = Math.max(0, level - rR);
  const ranks: Record<AbilitySlot, number> = { Q: 0, W: 0, E: 0, R: rR };
  const order = skillOrder ?? maxOrder(kit);
  for (const s of order) { if (points > 0 && kit.abilities[s].maxRank > 0) { ranks[s] = 1; points--; } }
  const cap = Math.ceil(level / 2);
  for (const s of order) {
    const max = Math.min(kit.abilities[s].maxRank, cap);
    const add = Math.max(0, Math.min(points, max - ranks[s]));
    ranks[s] += add; points -= add;
  }
  return ranks;
}

// ---------------------------------------------------------------- mitigation

/**
 * Damage multiplier against a resistance after reduction and penetration, in the game's order
 * (wiki "Armor penetration": flat reduction, % reduction, % penetration, flat penetration).
 * Penetration cannot take a resistance below 0; flat reduction can.
 */
export function mitigationMultiplier(resist: number, shredPercent: number, shredFlat: number, penPercent: number, penFlat: number): number {
  return resistanceMultiplier(effectiveResistance(resist, shredPercent, shredFlat, penPercent, penFlat));
}
/** The resistance a hit is calculated against, after reduction and penetration in the game's order (see mitigationMultiplier). */
export function effectiveResistance(resist: number, shredPercent: number, shredFlat: number, penPercent: number, penFlat: number): number {
  let r = resist - shredFlat;
  if (r > 0) {
    r *= 1 - Math.min(100, shredPercent) / 100;
    r *= 1 - Math.min(100, penPercent) / 100;
    r = Math.max(0, r - penFlat);
  }
  return r;
}
/** Damage multiplier of a resistance: 100 ÷ (100 + R) at R ≥ 0, 2 − 100 ÷ (100 − R) below 0 (wiki "Armor"). */
export function resistanceMultiplier(r: number): number {
  return r >= 0 ? 100 / (100 + r) : 2 - 100 / (100 - r);
}

// ---------------------------------------------------------------- helpers

function at(arr: number[] | undefined, idx: number, fallback = 0): number {
  if (!arr || arr.length === 0) return fallback;
  return arr[idx < arr.length ? idx : arr.length - 1] ?? fallback;
}

function coeffAt(c: number | number[], idx: number): number {
  return typeof c === 'number' ? c : at(c, idx);
}

/** The kit fields of a part that exist for the damage calculator (docs/SPEC-damage.md §1). The fight model reads two of
 *  them so that its averages do not change when a blend is split into variants: `hits` and `variantOf` / `variantWeight`. */
export type PartExtras = Pick<EffectPart, 'label' | 'variantOf' | 'variantWeight' | 'blend' | 'hits'>;
type XPart = EffectPart;

/** Hits per cast a part's amount is delivered (EffectPart.hits, per rank; 1 when absent). */
export function partHits(part: EffectPart, idx: number): number {
  const h = (part as XPart).hits;
  if (h === undefined) return 1;
  return typeof h === 'number' ? h : at(h, idx, 1);
}

/**
 * Weight of each part in the fight average. A part that is one of several alternatives (`variantOf`) counts with its
 * `variantWeight` (default: an equal share of its group); every other part counts once.
 */
export function variantWeights(parts: EffectPart[]): number[] {
  const groups = new Map<string, number>();
  for (const p of parts) { const g = (p as XPart).variantOf; if (g !== undefined) groups.set(g, (groups.get(g) ?? 0) + 1); }
  if (!groups.size) return parts.map(() => 1);
  return parts.map((p) => {
    const x = p as XPart;
    if (x.variantOf === undefined) return 1;
    return x.variantWeight ?? 1 / (groups.get(x.variantOf) ?? 1);
  });
}

/**
 * Amount of one effect part for one cast on one target, before mitigation, as the fight model counts it: the hits per
 * cast (`hits`) and the share that realistically lands (`hitShare`) included. `idx` = rank − 1 (abilities) or
 * level − 1 (passive).
 */
export function partAmount(part: EffectPart, idx: number, d: Derived, S: Scenario): number {
  let v = at(part.base, idx);
  for (const r of part.ratios) {
    let c = coeffAt(r.coeff, idx);
    if (r.coeffScaling) for (const cs of r.coeffScaling) c += coeffAt(cs.coeff, idx) * ratioStatValue(cs.stat, d, S);
    v += c * ratioStatValue(r.stat, d, S);
  }
  return v * partHits(part, idx) * (part.hitShare ?? 1);
}

/**
 * Expected casts in one fight of something that is cast at the start and then again every `interval` seconds,
 * when the fight length is spread (exponentially) around T: 1 + 1 ÷ (e^(interval ÷ T) − 1).
 * Short intervals: ≈ T ÷ interval + 0.5. Long intervals: → 1 (the second cast rarely comes). Smooth in between.
 */
export function castsInFight(interval: number, T: number): number {
  const x = Math.max(interval, 1e-6) / Math.max(T, 1e-6);
  return x > 40 ? 1 : 1 + 1 / Math.expm1(x);
}
/**
 * Share of fights in which something on a cooldown is available, when fights arrive at random with mean spacing
 * `interval` and it is used in the first fight in which it is ready and wanted (`chance` = the probability that a
 * fight calls for it; 1 for an ultimate or an item active, lower for an emergency effect). Renewal argument: one use
 * per (cooldown + interval ÷ chance) seconds, a fight every `interval` seconds → uses per fight =
 * chance × interval ÷ (interval + chance × cooldown). With chance 1: interval ÷ (interval + cooldown).
 */
export function availabilityOf(cooldown: number, interval: number, chance = 1): number {
  const cd = Math.max(0, cooldown), p = Math.max(0, Math.min(1, chance));
  return p * interval / Math.max(interval + p * cd, 1e-9);
}

/** Extra charges gained during the fight for something recharging every `recharge` seconds (same fight-length spread). */
function rechargesInFight(recharge: number, T: number): number {
  const x = Math.max(recharge, 1e-6) / Math.max(T, 1e-6);
  return x > 40 ? 0 : 1 / Math.expm1(x);
}

// ---------------------------------------------------------------- cast allocation

/** One thing the champion can spend casting time and mana on. `timed` = takes a cast slot (toggles do not). */
export interface CastOption { value: number; mana: number; wanted: number; timed: boolean }
export interface Allocation { x: number[]; extra: number; mana: number; lambda: number }

const EPS_VALUE = 1e-9;

function allocateAt(opts: CastOption[], order: number[], lambda: number, freeSlots: number, extraSlots: number, extraCost: number, out: number[]): { extra: number; mana: number } {
  // order = indices of the timed options; sorted here by reduced value (insertion sort: at most 4 entries)
  for (let i = 1; i < order.length; i++) {
    const k = order[i];
    const rk = opts[k].value - lambda * opts[k].mana;
    let j = i - 1;
    while (j >= 0 && opts[order[j]].value - lambda * opts[order[j]].mana < rk) { order[j + 1] = order[j]; j--; }
    order[j + 1] = k;
  }
  let free = freeSlots, extraLeft = extraSlots, extra = 0, mana = 0;
  for (let i = 0; i < opts.length; i++) {
    const o = opts[i];
    if (o.timed) { out[i] = 0; continue; }
    out[i] = o.value - lambda * o.mana > 0 ? o.wanted : 0;
    mana += out[i] * o.mana;
  }
  for (const k of order) {
    const o = opts[k];
    const r = o.value - lambda * o.mana;
    if (!(r > 0)) break;
    let left = o.wanted, x = 0;
    const a = Math.min(left, free);
    x += a; left -= a; free -= a;
    if (left > 0 && r > extraCost && extraLeft > 0) {
      const b = Math.min(left, extraLeft);
      x += b; extraLeft -= b; extra += b;
    }
    out[k] = x;
    mana += x * o.mana;
  }
  return { extra, mana };
}

/**
 * The rotation's choice of casts: maximise Σ value × casts − extraCost × (casts beyond the free casting time)
 * subject to casts ≤ wanted, the casting time, and the mana budget. A small linear programme solved exactly
 * (greedy by value net of a mana price; the mana price is found among the finitely many points where the greedy
 * order changes). Because it is an optimum over a feasible set that only grows when a cooldown gets shorter,
 * a shorter cooldown can never lower the objective: the champion simply does not cast more of something worse.
 */
export function allocateCasts(opts: CastOption[], freeSlots: number, extraSlots: number, extraCost: number, manaBudget: number): Allocation {
  const n = opts.length;
  const order: number[] = [];
  for (let i = 0; i < n; i++) if (opts[i].timed) order.push(i);
  const x0 = new Array<number>(n).fill(0);
  const a0 = allocateAt(opts, order, 0, freeSlots, extraSlots, extraCost, x0);
  if (!(a0.mana > manaBudget + 1e-9)) return { x: x0, extra: a0.extra, mana: a0.mana, lambda: 0 };

  // candidate mana prices: where an option's net value crosses 0 or the extra-cast cost, or two options swap places
  const cand: number[] = [];
  for (let i = 0; i < n; i++) {
    const o = opts[i];
    if (!(o.mana > 0)) continue;
    cand.push(o.value / o.mana);
    if (o.timed && o.value > extraCost) cand.push((o.value - extraCost) / o.mana);
    for (let j = i + 1; j < n; j++) {
      const q = opts[j];
      if (!o.timed || !q.timed || Math.abs(o.mana - q.mana) < 1e-12) continue;
      const l = (o.value - q.value) / (o.mana - q.mana);
      if (l > 0) cand.push(l);
    }
  }
  cand.sort((a, b) => a - b);
  const pts: number[] = [];
  for (const c of cand) if (c > 1e-15 && (pts.length === 0 || c > pts[pts.length - 1] * (1 + 1e-12))) pts.push(c);
  // the solution is constant on each open interval (pts[k-1], pts[k]); interval 0 = (0, pts[0]), the last one is unbounded
  const mid = (k: number) => (k === 0 ? pts[0] / 2 : k >= pts.length ? pts[pts.length - 1] * 2 : (pts[k - 1] + pts[k]) / 2);
  const xa = new Array<number>(n).fill(0), xb = new Array<number>(n).fill(0);
  let lo = 0, hi = pts.length;            // mana(interval lo) may exceed the budget; mana(interval hi) = 0 never does
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (allocateAt(opts, order, mid(m), freeSlots, extraSlots, extraCost, xa).mana > manaBudget + 1e-9) lo = m + 1; else hi = m;
  }
  const below = allocateAt(opts, order, mid(lo), freeSlots, extraSlots, extraCost, xb);      // fits the budget
  if (lo === 0) return { x: xb, extra: below.extra, mana: below.mana, lambda: mid(0) };
  const above = allocateAt(opts, order, mid(lo - 1), freeSlots, extraSlots, extraCost, xa);    // overspends
  const span = above.mana - below.mana;
  const t = span > 1e-12 ? Math.max(0, Math.min(1, (manaBudget - below.mana) / span)) : 0;
  const x = new Array<number>(n);
  for (let i = 0; i < n; i++) x[i] = xb[i] + t * (xa[i] - xb[i]);
  return { x, extra: below.extra + t * (above.extra - below.extra), mana: below.mana + t * span, lambda: pts[lo - 1] };
}

// ---------------------------------------------------------------- the model

interface Piece { kind: 'attack' | 'ability'; damageType: DamageType; raw: number; critShare: number }

export function rotate(kit: ChampionKit, level: number, bag: StatBag, S: Scenario, mods?: Mods): RotationResult {
  const d = derive(kit, level, bag);
  const T = S.fightDuration;
  const I = Math.max(S.fightInterval, T);
  const ranks = mods?.ranks ?? abilityRanks(kit, level, mods?.skillOrder);
  const amp = mods?.amp;

  const physicalMult = mitigationMultiplier(S.target.armor, mods?.armorShredPercent ?? 0, mods?.armorShredFlat ?? 0, d.armorPenPercent, d.lethality);
  const magicMult = mitigationMultiplier(S.target.magicResist, mods?.mrShredPercent ?? 0, mods?.mrShredFlat ?? 0, d.magicPenPercent, d.magicPenFlat);
  const critFactor = 1 + d.critChance * (d.critMultiplier - 1);
  const critShareOf = d.critChance * d.critMultiplier / critFactor;
  const hsp = 1 + d.healShieldPower;
  const adaptiveType: DamageType = kit.adaptive === 'magic' ? 'magic' : 'physical';

  const allAmp = 1 + (amp?.all ?? 0);
  const critAmp = amp?.crits ?? 0;
  /** Post-mitigation, post-amplification multiplier of one damage piece (without the crit amplifier). */
  const multOf = (kind: 'attack' | 'ability', t: DamageType, isUlt: boolean): number => {
    let m = (t === 'physical' ? physicalMult * (1 + (amp?.physical ?? 0)) : t === 'magic' ? magicMult * (1 + (amp?.magic ?? 0)) : 1) * allAmp;
    m *= 1 + (kind === 'attack' ? amp?.attacks ?? 0 : amp?.abilities ?? 0);
    if (isUlt) m *= 1 + (amp?.ultimate ?? 0);
    return m;
  };
  const dealtOf = (p: Piece, isUlt: boolean) => p.raw * multOf(p.kind, p.damageType, isUlt) * (1 + p.critShare * critAmp);

  // ---- defense multiplier (needed to weigh self healing when choosing casts)
  const inc = S.incoming;
  const im = mods?.incoming;
  const intake = inc.physical * (100 / (100 + Math.max(0, d.armor))) * (im?.physical ?? 1)
    + inc.magic * (100 / (100 + Math.max(0, d.mr))) * (im?.magic ?? 1)
    + inc.true * (im?.true ?? 1);
  const ehpMult = 1 / Math.max(intake, 1e-6);
  const healWeight = CONSTANTS.SELF_HEAL_CAST_WEIGHT * ehpMult;
  const allyWeight = mods?.allyHealWeight ?? 1;
  /** What one damage piece adds to the rotation's objective: its damage, plus what that damage heals through vamp. */
  const valueOf = (p: Piece, isUlt: boolean) => dealtOf(p, isUlt)
    * (1 + healWeight * (d.omnivamp + (p.damageType === 'physical' ? d.physicalVamp : 0) + (p.kind === 'attack' ? d.lifeSteal : 0)));

  // ---- one basic attack and one on-hit application
  const passive = kit.passive && kit.passive.trigger !== 'none' ? kit.passive : undefined;
  const attackPieces: Piece[] = [{ kind: 'attack', damageType: 'physical', raw: d.AD * critFactor, critShare: critShareOf }];
  const onHitPieces: Piece[] = [];
  if (d.onHitDamage > 0) onHitPieces.push({ kind: 'attack', damageType: 'magic', raw: d.onHitDamage, critShare: 0 });
  let passiveSelfPerHit = 0, passiveAllyPerHit = 0;
  const passivePieces: Piece[] = [];          // per trigger of the champion passive
  let passiveSelf = 0, passiveAlly = 0;
  if (passive) {
    const pw = variantWeights(passive.parts);
    for (let pi = 0; pi < passive.parts.length; pi++) {
      const p = passive.parts[pi];
      const amount = partAmount(p, level - 1, d, S) * pw[pi];
      if (p.kind === 'damage') {
        if ((p.recipient ?? 'enemy') !== 'enemy') continue;
        passivePieces.push({ kind: passive.trigger === 'onHit' ? 'attack' : 'ability', damageType: p.damageType ?? adaptiveType,
          raw: amount * (p.canCrit ? critFactor : 1), critShare: p.canCrit ? critShareOf : 0 });
      } else if ((p.recipient ?? 'self') === 'self') passiveSelf += amount * hsp;
      else passiveAlly += amount * hsp;
    }
    if (passive.trigger === 'onHit') { passiveSelfPerHit = passiveSelf; passiveAllyPerHit = passiveAlly; }
  }
  let onHitValue = 0;                           // objective value of one on-hit application
  for (const p of onHitPieces) onHitValue += valueOf(p, false);
  if (passive?.trigger === 'onHit') { for (const p of passivePieces) onHitValue += valueOf(p, false); onHitValue += passiveAllyPerHit * allyWeight + passiveSelfPerHit * healWeight; }
  let attackValue = onHitValue;
  for (const p of attackPieces) attackValue += valueOf(p, false);
  let passivePerCast = 0;                       // objective value of one damaging cast through an on-ability passive
  if (passive?.trigger === 'onAbility') { for (const p of passivePieces) passivePerCast += valueOf(p, false); passivePerCast += passiveAlly * allyWeight + passiveSelf * healWeight; }

  // ---- pass 1: what every ability wants to do, and what one cast is worth
  // An ability is one option, or two when its per-second parts would run longer than the fight: the casts that still
  // fit their full duration ("full"), and further casts that only deliver the instant parts ("instant").
  const slots: AbilitySlot[] = ['Q', 'W', 'E', 'R'];
  const uses = {} as Record<AbilitySlot, AbilityUse>;
  interface Segment { slot: AbilitySlot; pieces: Piece[]; self: number; ally: number; onHit: number; seconds: number; healthCost: number; utility?: boolean }
  const options: CastOption[] = [];
  const segments: Segment[] = [];
  const tickPer: Record<AbilitySlot, boolean> = { Q: false, W: false, E: false, R: false };
  const manaMult = mods?.manaCostMult ?? 1;
  // the resource that limits casts: mana, or (release-fixlist D6) an energy pool from the kit
  const resourceType: 'mana' | 'energy' | 'none' = kit.usesMana ? 'mana' : kit.resourcePool ? 'energy' : 'none';
  const attackPool = d.attackSpeed * Math.max(0, Math.min(1, kit.autoUptime)) * T;     // attacks that "next attack" abilities can ride on
  let utilityPerCast = 0;                       // set when the engine supplies the utility reference (Mods.utilityRef)
  // Abilities delivered by the next N basic attacks share the attacks landed. Who gets them is decided by value: the
  // ability worth most per attack used is served first (the exact answer for one shared budget). The plan is made
  // once without the limit to learn what each wants and is worth, and again with the shares when attacks run short.
  let attackCaps: Partial<Record<AbilitySlot, number>> | undefined;
  const riders: { slot: AbilitySlot; wanted: number; per: number; value: number }[] = [];
  // Health costs (AbilityKit.healthCost): a cast that costs health takes it out of the caster's own health. It is worth
  // that much less in the choice of casts (at the same rate as own healing), it lowers E, and the health spent on
  // costs in one fight is limited to HEALTH_COST_POOL_SHARE of the pool - shared by value per point of health, like the
  // attacks above.
  let healthCaps: Partial<Record<AbilitySlot, number>> | undefined;
  const payers: { slot: AbilitySlot; wanted: number; per: number; value: number }[] = [];
  const healthBudget = CONSTANTS.HEALTH_COST_POOL_SHARE * d.health;
  const plan = () => {
  options.length = 0; segments.length = 0; riders.length = 0; payers.length = 0; utilityPerCast = 0;
  tickPer.Q = tickPer.W = tickPer.E = tickPer.R = false;
  for (const slot of slots) {
    const a = kit.abilities[slot];
    const rank = ranks[slot];
    const use: AbilityUse = { rank, cooldown: 0, casts: 0, activeSeconds: 0, availability: 1, targets: 1, damaging: false };
    uses[slot] = use;
    if (rank <= 0) continue;
    const idx = rank - 1;
    const isUlt = slot === 'R';
    const haste = a.cooldownIgnoresHaste ? 0 : d.abilityHaste + (isUlt ? d.ultimateHaste : d.basicAbilityHaste);
    const hasteMult = 100 / (100 + Math.max(-50, haste));
    let cd = at(a.cooldown, idx) * hasteMult;
    const rate = isUlt ? mods?.cooldownRate?.ultimate : mods?.cooldownRate?.basic;
    if (rate) cd = cd / (1 + rate * cd);
    use.cooldown = cd;

    let maxDuration = 0, perSecondDuration = 0;
    for (const p of a.parts) {
      const dur = p.perSecond ? (p.duration ?? CONSTANTS_LOCAL.PER_SECOND_DEFAULT_DURATION) : (p.duration ?? 0);
      if (dur > maxDuration) maxDuration = dur;
      if (p.perSecond && dur > perSecondDuration) perSecondDuration = dur;
      if (p.kind === 'damage' && (p.recipient ?? 'enemy') === 'enemy') { use.damaging = true; if (p.perSecond) tickPer[slot] = true; }
    }
    // `global` means map-wide range in the kit data; it only hits "everyone" when the kit says so with maxTargets >= 5.
    const enemies = a.targeting === 'single' ? 1
      : a.targeting === 'global' && (a.maxTargets ?? 0) >= 5 ? Math.min(a.maxTargets ?? 5, CONSTANTS.GLOBAL_TARGET_FACTOR * S.targetsHit)
      : Math.min(S.targetsHit, a.maxTargets ?? Infinity);
    // the main target in full, every further enemy at SECONDARY_TARGET_WEIGHT
    use.targets = 1 + CONSTANTS.SECONDARY_TARGET_WEIGHT * Math.max(0, enemies - 1);

    let wanted: number;
    // An ability with nothing to deliver (a passive in an ability slot, or a cast the kit gives no effect) is not cast:
    // it takes no casting time, triggers nothing and gains nothing from haste. The exception is an ultimate whose
    // value is its utility (utilityShare).
    if (a.parts.length === 0 && !(isUlt && (a.utilityShare ?? 0) > 0)) wanted = 0;
    else if (a.isToggle) wanted = 1;
    else {
      const interval = Math.max(CONSTANTS.MIN_CAST_INTERVAL, cd + (a.cooldownStartsOnEnd ? maxDuration : 0));
      wanted = castsInFight(interval, T);
      if (a.charges && a.charges.max > 1) {
        const recharge = Math.max(CONSTANTS.MIN_CAST_INTERVAL, at(a.charges.recharge, idx, at(a.cooldown, idx)) * hasteMult);
        const between = Math.max(CONSTANTS.MIN_CAST_INTERVAL, cd);
        wanted = Math.min(a.charges.max + rechargesInFight(recharge, T), castsInFight(between, T));
      }
      if (isUlt) {
        // Ultimate availability (SPEC §6.1): fights arrive at random, on average every I seconds, and the ultimate is
        // used in the first fight in which it is ready. One use per (cooldown + the wait for the next fight), so the
        // long-run share of fights that have it is I ÷ (I + cooldown): smooth, rising with haste at every cooldown.
        use.availability = availabilityOf(cd, I);
        wanted *= use.availability;
      }
    }
    // An ability delivered by the next N basic attacks cannot be used more often than attacks are landed, and several
    // such abilities share the attacks. It takes no casting time of its own and adds no attacks.
    const viaAttacks = !a.isToggle && (a.attackModifier?.attacks ?? 0) > 0;
    let rider: (typeof riders)[number] | undefined;
    if (viaAttacks) {
      const per = a.attackModifier!.attacks;
      if (attackCaps) wanted = Math.min(wanted, attackCaps[slot] ?? 0);
      else { rider = { slot, wanted, per, value: 0 }; riders.push(rider); }
    }
    // health paid per cast: flat + ratios on the caster's stats + a share of current health (half the pool on average)
    let healthCost = 0;
    if (a.healthCost && !a.isToggle) {
      const h = a.healthCost;
      healthCost = at(h.base, idx);
      for (const ra of h.ratios ?? []) healthCost += coeffAt(ra.coeff, idx) * ratioStatValue(ra.stat, d, S);
      healthCost += at(h.percentCurrent, idx) / 100 * CONSTANTS.OWN_AVERAGE_HEALTH_SHARE * d.health;
      healthCost = Math.max(0, healthCost);
    }
    let payer: (typeof payers)[number] | undefined;
    if (healthCost > 0) {
      if (healthCaps) wanted = Math.min(wanted, healthCaps[slot] ?? 0);
      else { payer = { slot, wanted, per: healthCost, value: 0 }; payers.push(payer); }
    }
    // per-second parts cannot run longer than the fight: only this many casts get their full duration
    let fullCasts = a.isToggle || !(perSecondDuration > 0) ? wanted : Math.min(wanted, T * use.availability / perSecondDuration);

    const build = (withPerSecond: boolean): { seg: Segment; value: number } => {
      const seg: Segment = { slot, pieces: [], self: 0, ally: 0, onHit: 0, healthCost, seconds: a.isToggle ? T * CONSTANTS.TOGGLE_UPTIME : withPerSecond ? maxDuration : 0 };
      let value = 0;
      const vw = variantWeights(a.parts);
      for (let pi = 0; pi < a.parts.length; pi++) {
        const p = a.parts[pi];
        let amount = partAmount(p, idx, d, S) * vw[pi];
        if (p.perSecond) {
          if (!withPerSecond) continue;
          amount *= a.isToggle ? seg.seconds : (p.duration ?? CONSTANTS_LOCAL.PER_SECOND_DEFAULT_DURATION);
        }
        if (p.kind === 'damage') {
          if ((p.recipient ?? 'enemy') !== 'enemy') continue;
          const piece: Piece = { kind: 'ability', damageType: p.damageType ?? adaptiveType,
            raw: amount * (p.canCrit ? critFactor : 1) * use.targets, critShare: p.canCrit ? critShareOf : 0 };
          seg.pieces.push(piece);
          value += valueOf(piece, isUlt);
          if (p.appliesOnHit && !viaAttacks) seg.onHit += 1;
        } else {
          const recipient = p.recipient ?? 'self';
          if (recipient === 'self') seg.self += amount * hsp;
          else if (recipient === 'ally') seg.ally += amount * hsp * (a.targeting === 'single' ? 1 : Math.max(1, Math.min(S.alliesAffected, a.maxTargets ?? Infinity)));
        }
      }
      value += seg.ally * allyWeight + (seg.self - healthCost) * healWeight + seg.onHit * onHitValue + (use.damaging ? passivePerCast : 0);
      return { seg, value };
    };

    let mana = 0;
    if (resourceType !== 'none' && a.costType === resourceType) {
      mana = (at(a.cost, idx) + at(a.costPerSecond, idx) * (a.isToggle ? T * CONSTANTS.TOGGLE_UPTIME : maxDuration)) * (resourceType === 'mana' ? manaMult : 1);
    }
    const full = build(true);
    if (rider) rider.value = full.value;
    if (payer) payer.value = full.value;
    // a cast that costs more health than it is worth is not made (an ability without a health cost is cast whenever
    // time and mana are free, even when the model sees nothing in it)
    const worthIt = !(healthCost > 0) || full.value > 0;
    if (!worthIt) { wanted = 0; fullCasts = 0; if (payer) payer.wanted = 0; }
    // The ultimate's utility (utilityShare) is part of what a cast is worth, so it is not dropped for lack of mana.
    // One cast per fight delivers it: the first `availability` casts carry utilityShare ÷ (1 − utilityShare) of the
    // reference output each, further casts inside the same fight add none.
    let utilityCasts = 0;
    if (isUlt && (a.utilityShare ?? 0) > 0 && (mods?.utilityRef ?? 0) > 0 && wanted > 0) {
      const sh = Math.min(0.9, a.utilityShare ?? 0);
      utilityPerCast = sh / (1 - sh) * (mods?.utilityRef ?? 0);
      utilityCasts = Math.min(fullCasts, use.availability);
      if (rider) rider.value += utilityPerCast * Math.min(1, utilityCasts / Math.max(wanted, 1e-9));
      options.push({ value: Math.max(full.value + utilityPerCast, EPS_VALUE), mana, wanted: utilityCasts, timed: !a.isToggle && !viaAttacks });
      segments.push({ ...full.seg, utility: true });
    }
    if (fullCasts > utilityCasts + 1e-12 || utilityCasts === 0) {
      options.push({ value: Math.max(full.value, EPS_VALUE), mana, wanted: fullCasts - utilityCasts, timed: !a.isToggle && !viaAttacks });
      segments.push(full.seg);
    }
    if (wanted > fullCasts + 1e-12) {
      const instant = build(false);
      if (!(healthCost > 0) || instant.value > 0) {
        options.push({ value: Math.max(instant.value, EPS_VALUE), mana, wanted: wanted - fullCasts, timed: !viaAttacks });
        segments.push(instant.seg);
      }
    }
  }
  };
  const sharePool = (list: typeof riders, pool: number): Partial<Record<AbilitySlot, number>> | undefined => {
    let need = 0;
    for (const x of list) need += x.wanted * x.per;
    if (!(need > pool + 1e-9)) return undefined;
    const caps: Partial<Record<AbilitySlot, number>> = {};
    let left = pool;
    for (const x of [...list].sort((p, q) => q.value / q.per - p.value / p.per)) {
      const got = Math.min(x.wanted, left / x.per);
      caps[x.slot] = got;
      left = Math.max(0, left - got * x.per);
    }
    return caps;
  };
  plan();
  if (riders.length) {
    attackCaps = sharePool(riders, attackPool);
    if (attackCaps) plan();
  }
  if (payers.length) {
    healthCaps = sharePool(payers, healthBudget);
    if (healthCaps) plan();
  }

  // ---- casting time and mana
  // Time not spent attacking is free casting time. Further casts are possible, but each takes CAST_TIME away from
  // attacking, so they only happen when a cast is worth more than the attacks it replaces.
  const attackSeconds0 = Math.max(0, Math.min(1, kit.autoUptime)) * T;
  const freeSlots = Math.max(0, T - attackSeconds0) / CONSTANTS.CAST_TIME;
  const extraSlots = attackSeconds0 / CONSTANTS.CAST_TIME;
  const extraCost = CONSTANTS.CAST_TIME * d.attackSpeed * attackValue;
  // Mana: the fight starts in one of a few equally likely mana states (what the last fight left, plus what regenerated
  // since, at most a full pool); the casts are the average over the states.
  let manaWanted = 0;                           // what the time-limited rotation costs when the resource is no object
  const pool = resourceType === 'mana' ? d.mana : resourceType === 'energy' ? kit.resourcePool!.max : 0;
  const regenPerSecond = resourceType === 'mana' ? d.manaRegenPerSecond : resourceType === 'energy' ? kit.resourcePool!.regenPerSecond : 0;
  const manaFlat = resourceType === 'none' ? 0 : regenPerSecond * I + (resourceType === 'mana' ? mods?.extraMana ?? 0 : 0);
  const manaSupply = resourceType === 'none' ? 0 : Math.min(pool, CONSTANTS.MANA_POOL_SHARE * pool + manaFlat);      // in the average state
  let alloc: Allocation;
  const anyMana = resourceType !== 'none' && options.some((o) => o.mana > 0 && o.wanted > 0);
  if (!anyMana) alloc = allocateCasts(options, freeSlots, extraSlots, extraCost, Infinity);
  else {
    const states = CONSTANTS.MANA_START_STATES;
    const free = allocateCasts(options, freeSlots, extraSlots, extraCost, Infinity);
    const x = new Array<number>(options.length).fill(0);
    let extra = 0, mana = 0;
    for (const f of states) {
      const budget = Math.min(pool, f * pool + manaFlat) + regenPerSecond * T;
      const a = free.mana <= budget ? free : allocateCasts(options, freeSlots, extraSlots, extraCost, budget);
      for (let i = 0; i < x.length; i++) x[i] += a.x[i] / states.length;
      extra += a.extra / states.length;
      mana += a.mana / states.length;
    }
    alloc = { x, extra, mana, lambda: 0 };
    manaWanted = free.mana;
  }

  // ---- pass 2: damage, healing, shielding
  const components: Component[] = [];
  const bySource: Record<Source, number> = { autos: 0, Q: 0, W: 0, E: 0, R: 0, passive: 0 };
  let damage = 0, allyHealShield = 0, selfHealShield = 0, physicalDealt = 0, attackDealt = 0, healthSpent = 0;
  let casts = 0, abilityHits = 0, abilityHitTargets = 0, onHitFromAbilities = 0, ultimateHits = 0, damagingCasts = 0, damagingCastTargets = 0;
  let wantedTimed = 0, gotTimed = 0, utilityCastsMade = 0;

  const push = (source: Source, piece: Piece, isUltimate: boolean, times: number) => {
    const raw = piece.raw * times;
    if (!(raw > 0)) return;
    const mult = multOf(piece.kind, piece.damageType, isUltimate);
    const dealt = raw * mult * (1 + piece.critShare * critAmp);
    const critDealt = raw * mult * piece.critShare * (1 + critAmp);
    components.push({ source, kind: piece.kind, damageType: piece.damageType, isUltimate, dealt, critDealt });
    bySource[source] += dealt;
    damage += dealt;
    if (piece.damageType === 'physical') physicalDealt += dealt;
    if (piece.kind === 'attack') attackDealt += dealt;
  };

  for (let i = 0; i < options.length; i++) {
    const seg = segments[i];
    const slot = seg.slot;
    const a = kit.abilities[slot];
    const use = uses[slot];
    const isUlt = slot === 'R';
    const x = alloc.x[i];
    if (options[i].timed) { wantedTimed += options[i].wanted; gotTimed += x; }
    use.casts += x;
    const seconds = Math.min(T - use.activeSeconds, x * seg.seconds);
    use.activeSeconds += seconds;
    casts += x;
    if (use.damaging) {
      const hits = a.isToggle ? seconds : tickPer[slot] ? Math.max(x, seconds) : x;
      abilityHits += hits;
      abilityHitTargets += hits * use.targets;
      damagingCasts += x;
      damagingCastTargets += x * use.targets;
      if (isUlt) ultimateHits += hits;
    }
    for (const piece of seg.pieces) push(slot, piece, isUlt, x);
    onHitFromAbilities += seg.onHit * x;
    selfHealShield += seg.self * x;
    healthSpent += seg.healthCost * x;
    allyHealShield += seg.ally * x;
    bySource[slot] += seg.ally * x * allyWeight;
    if (seg.utility) utilityCastsMade += x;
  }

  // ---- basic attacks (casts beyond the free casting time were taken out of the attack time)
  const attacks = d.attackSpeed * Math.max(0, attackSeconds0 - alloc.extra * CONSTANTS.CAST_TIME);
  for (const p of attackPieces) push('autos', p, false, attacks);
  const onHitApplications = attacks + onHitFromAbilities;
  for (const p of onHitPieces) push('autos', p, false, onHitApplications);

  // ---- champion passive
  if (passive) {
    const times = passive.trigger === 'onHit' ? onHitApplications : passive.trigger === 'perSecond' ? T : damagingCasts;
    for (const p of passivePieces) push('passive', p, false, times);
    selfHealShield += passiveSelf * times;
    allyHealShield += passiveAlly * times;
    bySource.passive += passiveAlly * times * allyWeight;
  }

  // ---- utility of the ultimate (kits: AbilityKit.utilityShare): output that is not damage, healing or shielding.
  // utilityShare ÷ (1 − utilityShare) of the champion's output without it, when the ultimate is up and cast.
  let utility = 0;
  const share = kit.abilities.R.utilityShare ?? 0;
  if (share > 0 && uses.R.rank > 0) {
    if (mods?.utilityRef !== undefined) utility = utilityPerCast * utilityCastsMade;  // the engine: measured against the standard loadout
    else { const sh = Math.min(0.9, share); utility = uses.R.availability * sh / (1 - sh) * (damage + allyHealShield * allyWeight); }
    bySource.R += utility;
  }

  const O = damage + allyHealShield * allyWeight + utility;

  // ---- defense
  const vampHealing = d.lifeSteal * attackDealt + d.omnivamp * damage + d.physicalVamp * physicalDealt;
  // health paid for casts comes out of the pool (never more than HEALTH_COST_POOL_SHARE of it: see the plan above)
  healthSpent = Math.min(healthSpent, healthBudget);
  const rawHealth = d.health + selfHealShield - healthSpent + d.healthRegenPerSecond * T + vampHealing + (mods?.extraSelfHealth ?? 0);
  const E = rawHealth * ehpMult;

  const manaNeed = manaWanted;
  return {
    d, O, E, damage, allyHealShield, allyHealWeight: allyWeight, utility, bySource, components, abilities: uses,
    attacks, onHitApplications, casts, abilityHits, damagingCasts,
    avgAbilityTargets: abilityHits > 0 ? abilityHitTargets / abilityHits : 1,
    avgCastTargets: damagingCasts > 0 ? damagingCastTargets / damagingCasts : 1,
    ultimateCasts: uses.R.casts, ultimateHits,
    castFactor: wantedTimed > 0 ? Math.min(1, gotTimed / wantedTimed) : 1,
    manaFactor: resourceType !== 'none' && manaNeed > 0 ? Math.min(1, alloc.mana / manaNeed) : 1,
    manaNeed, manaSupply, manaSpent: alloc.mana,
    physicalMult, magicMult, physicalDealt, attackDealt,
    ehpMult, rawHealth, selfHealShield, vampHealing, healthSpent,
  };
}
