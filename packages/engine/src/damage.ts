// Damage calculator (docs/SPEC-damage.md §2): what one cast, one attack or one item proc does to a configurable target
// dummy. A calculator, not a valuation: full hits, the game's numbers, nothing averaged over a fight except where the
// kit data or an item model can only say an average (those lines are flagged). It reads the same stat sheet as the
// valuation (engine.ts builds it with grantSheet) and the same mitigation code as the fight model (rotation.ts).

import { CONSTANTS } from './constants.ts';
import type { Derived } from './stats.ts';
import { ratioStatValue } from './stats.ts';
import { effectiveResistance, resistanceMultiplier, variantWeights } from './rotation.ts';
import type { PartExtras } from './rotation.ts';
import { abilityImmobilizes, holderWindowShare, rampRates, resolveAmount, resolveDamageType, resolveNum } from './effects.ts';
import type { AbilityKit, AbilitySlot, ChampionKit, EffectPart, Ratio, RatioStat } from './kit-types.ts';
import type { Effect, ItemModel, Num, Ramp, Tunable } from './model-types.ts';
import type { RunePage, RunePageSpec } from './rune-types.ts';
import type { StatKey } from './stat-keys.ts';
import type { Scenario } from './types.ts';

// ---------------------------------------------------------------- contract types (SPEC-damage.md §2)

export interface DummyTarget {
  maxHealth: number;               // total max health
  bonusHealth?: number;            // part of maxHealth that is bonus health (for bonus-health effects); default 0
  currentHealthPercent?: number;   // 0..100, default 100 (current/missing-health damage, executes)
  armor: number;
  magicResist: number;
  level?: number;                  // for level-scaled target effects, default = champion level
  damageReductionPercent?: number; // flat % reduction of all damage taken (e.g. a defensive buff), default 0
}

export type ComboToken = 'Q' | 'W' | 'E' | 'R' | 'A';

export interface DamageCalcRequest {
  championId: string;
  level: number;                                         // 1..18
  ranks?: Partial<Record<'Q' | 'W' | 'E' | 'R', number>>; // default: engine's skill order at that level
  itemIds?: number[];                                    // up to 6; stats, amplifiers, penetration, on-hit procs
  target: DummyTarget;
  crit?: 'none' | 'expected' | 'always';                 // default 'expected' (chance-weighted)
  tunables?: Record<number, Record<string, number>>;     // item tunables (stacks etc.)
  extraStats?: Partial<Record<StatKey, number>>;         // manual stat additions (e.g. runes), optional
  combo?: string[];                                      // tokens Q W E R A; default: see combo below
  /** ADDITIVE (2026-12-05): stacks on the target per ability slot (Darius R Hemorrhage, Tristana E charges), for
   *  alternatives the kit selects by stacks; between the two ends the value is interpolated. */
  stacks?: Partial<Record<'P' | 'Q' | 'W' | 'E' | 'R', number>>;
  /** ADDITIVE (runes, docs/SPEC-runes.md §2): the rune page. Omitted / 'default' = the champion's default page when the
   *  data has one, else none; 'none' = no runes. */
  runes?: RunePageSpec;
  /** ADDITIVE (runes): tunables of rune models, by rune id. */
  runeTunables?: Record<number, Record<string, number>>;
  /** ADDITIVE (rune round 2): the caster's health in %, default 100 - holder-health effects (Last Stand, Absolute Focus,
   *  Second Wind's missing-health ratio) hold or not at this value. */
  holderHealthPercent?: number;
}

export interface DamageLine {
  label: string;                       // from EffectPart.label or generated
  kind: 'damage' | 'heal' | 'shield';
  damageType?: 'physical' | 'magic' | 'true';
  hits: number;                        // hits per cast counted in `raw`
  raw: number;                         // before mitigation, full hit, per cast (or per second when perSecond)
  afterMitigation: number;             // after the dummy's resistances, penetration and reduction
  perSecond?: boolean; duration?: number; totalOverDuration?: number;
  canCrit?: boolean;
  formula: string;                     // player language: "200 + 70% AP (175) = 375"
  variantOf?: string; blend?: string; modelledHitShare?: number;
  notes?: string[];
  /** ADDITIVE (2026-12-05): on a `variantOf` line, whether this alternative is the one counted for this cast. */
  counted?: boolean;
}

export interface AbilityDamage {
  slot: 'P' | 'Q' | 'W' | 'E' | 'R';
  name: string; rank: number; maxRank: number;
  cooldown?: number;                   // after ability/ultimate haste
  cost?: { amount: number; resource: string; perSecond?: boolean; healthCost?: number };
  lines: DamageLine[];
  totalAfterMitigation: number;        // sum of non-alternative damage lines for one cast (DoTs over full duration)
  percentOfCurrentHealth: number;
  quality: 'exact' | 'approximate' | 'not-modelled';
  notes?: string[];
  /** ADDITIVE: an icon file name under img/spell/ or img/passive/ when the kit carries one. */
  icon?: string;
  /**
   * ADDITIVE (2026-12-05): set for a toggle ability. Its per-second lines (`perSecond`, no `duration`) last as long as it
   * is on, so they are not in `totalAfterMitigation` or the combo; `damagePerSecond` is their enemy damage per second
   * after mitigation, for the UI to multiply by a time of its choosing.
   */
  toggle?: { damagePerSecond: number };
}

export interface ComboStep {
  what: string; damage: number; remainingHealth: number;
  /** ADDITIVE: the step comes after the dummy is dead; its damage is not counted in the total. */
  afterKill?: boolean;
  /** ADDITIVE (rune round 2): when the step starts on the combo's clock, s (attack: 1 ÷ attack speed; cast: MIN_CAST_INTERVAL). */
  time?: number;
}

export interface DamageReport {
  championId: string; level: number; ranks: Record<'Q' | 'W' | 'E' | 'R', number>;
  stats: Record<string, number>;
  mitigation: { physical: number; magic: number; effectiveArmor: number; effectiveMagicResist: number };
  autoAttack: { raw: number; afterMitigation: number; critChance: number; onHit: DamageLine[]; total: number };
  abilities: AbilityDamage[];
  itemProcs: { itemId: number; name: string; lines: DamageLine[] }[];
  /** ADDITIVE (runes): the page's damage procs, same shape as itemProcs (empty without runes). */
  runeProcs: { runeId: number; name: string; lines: DamageLine[] }[];
  /** ADDITIVE (runes): the page used (absent: no runes), where it came from, and why it is not legal (if it is not). */
  runePage?: { page: RunePage; source: 'request' | 'default'; problems: string[] };
  combo: { sequence: string[]; steps: ComboStep[]; total: number; percentOfCurrentHealth: number; kills: boolean;
           /** ADDITIVE: damage beyond what killed the dummy (the killing step's excess plus every step after it). */
           overkill: number };
  warnings: string[];
  /** ADDITIVE (SPEC-dps.md §1): internal - set only when the engine runs a simulation (CalcInput.sim); damageCalc never returns it */
  simulation?: SimOutput;
  /** ADDITIVE (SPEC-dummy-play.md §1): internal - the session's fight machine (CalcInput.session) */
  session?: FightMachine;
}

// ---------------------------------------------------------------- fight simulation (SPEC-dps.md §1; engine.simulateFight)

export type SimSource = 'A' | 'Q' | 'W' | 'E' | 'R' | 'P' | 'item' | 'rune';
/** What the engine hands buildDamageReport to simulate (resolved from FightSimRequest). */
export interface SimSpec {
  duration: number;
  /** priority: abilities in order; 'A' = attack when ready (nothing after it is tried) */
  order: ComboToken[];
  useUltimate: boolean;
  resources: boolean;
  stopAtKill: boolean;
  castTime: (slot: AbilitySlot) => number;
  /** whether to cast a ready ability now (auto mode holds an execute until it kills or the fight ends) */
  wantsCast: (slot: AbilitySlot, hp: number, damage: () => number, timeLeft: number) => boolean;
  /** auto rotation: attack right after a cast when the attack is ready and carries a spellblade or an empowered ability */
  weave?: boolean;
}
export interface SimOutput {
  events: { t: number; what: string; source: SimSource; sourceId?: number; damage: number; damageType: 'physical' | 'magic' | 'true'; crit?: boolean; remainingHealth: number;
    procId?: string; kind?: 'hit' | 'proc' | 'dot' | 'active' }[];
  tally: { source: SimSource; sourceId?: number; label: string; damage: number; casts: number; hits: number }[];
  byType: { physical: number; magic: number; true: number };
  dealt: number; timeToKill?: number; hp: number;
  /** every accepted input on the clock: attacks, casts, toggle switches (replayable in a fight session) */
  actions?: { t: number; action: 'A' | 'Q' | 'W' | 'E' | 'R' | 'I1' | 'I2' | 'I3' | 'I4' | 'I5' | 'I6' }[];
  resourceLog?: { t: number; mana?: number; energy?: number; health?: number }[];
}
/** Why a session input was rejected (SPEC-dummy-play.md §1); 'no-damage' comes with accepted: true. */
export type SessionReason = 'cooldown' | 'resource' | 'not-learned' | 'attack-not-ready' | 'dead' | 'no-damage';
/** The fight machine behind a session (internal; engine.createFightSession wraps it). */
export interface FightMachine {
  act(action: 'A' | 'Q' | 'W' | 'E' | 'R' | 'I1' | 'I2' | 'I3' | 'I4' | 'I5' | 'I6', t: number): { accepted: boolean; reason?: SessionReason; readyIn?: number; events: SimOutput['events'] };
  advance(t: number): SimOutput['events'];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  machine: any;
  ramps: NonNullable<CalcInput['comboRamps']>;
  toggledOn: Set<AbilitySlot>;
}
/** Auto rotation: after a cast with a charged spellblade (or an empowered attack pending), the next cast waits up to this
 *  long for the attack to be ready (a judgment value: about one cast time of waiting, as a player weaves). */
export const SIM_WEAVE_WAIT = 0.5;
/** Damage over time and toggles tick every SIM_TICK seconds in the simulation. */
export const SIM_TICK = 0.25;

// ---------------------------------------------------------------- inputs from the engine

/** One item of the request as the engine resolved it (limits and unique passives applied). */
export interface CalcItem {
  itemId: number; name: string; model?: ItemModel; tun?: Record<string, number>;
  /** passive refs (whole passive) and `${ref}/${effectId}` (one effect) that do not count in this build */
  suppressed: Set<string>;
  notOwnable?: string;
  /** ADDITIVE (runes): a rune or shard of the page (itemId is then the rune id): its procs go to runeProcs */
  rune?: boolean;
  /** ADDITIVE (SPEC-dummy-runes-items-smite.md §1): icon file, keystone flag (runes), the item's actives (ref, name,
   *  cooldown from items.json, consumable) for the fight session's inventory bar */
  icon?: string;
  keystone?: boolean;
  actives?: { ref: string; name: string; cooldown?: number; consumable?: boolean }[];
}

export interface CalcInput {
  kit: ChampionKit;
  level: number;
  ranks: Record<AbilitySlot, number>;
  d: Derived;                           // the final stat sheet (base by level + items + grants + amplifiers + extra stats)
  rawCritChancePercent: number;         // crit chance on the sheet before the 100% cap
  S: Scenario;                          // fight constants + the dummy as target (for item amounts)
  target: DummyTarget;
  crit: 'none' | 'expected' | 'always';
  items: CalcItem[];
  combo?: string[];
  stacks?: DamageCalcRequest['stacks'];
  /** the engine's max order of the basic abilities (default combo order) */
  skillOrder?: AbilitySlot[];
  warnings: string[];
  /** ADDITIVE (runes): rune stats that stack with the holder's hits; `d` holds their fight-model average, the combo
   *  re-reads the sheet with `sheetAt(stacks per ramp)` before each step. */
  comboRamps?: { name: string; entry: number; effectId: string; stacks: number; hitsPerStack: number; hits: Ramp['hits']; perAttack?: number; perAbility?: number }[];
  /** ADDITIVE (SPEC-dps.md §1): run the timed fight simulation instead of the combo (engine.simulateFight). */
  sim?: SimSpec;
  /** ADDITIVE (SPEC-dummy-play.md §1): build a fight machine for a player-driven session (engine.createFightSession). */
  session?: { resources: boolean; castTime: (slot: AbilitySlot) => number };
  sheetAt?: (stacks: number[]) => { d: Derived; rawCrit: number };
}

type XPart = EffectPart & PartExtras;

// ---------------------------------------------------------------- formatting

const RATIO_WORDS: Record<RatioStat, string> = {
  ap: 'AP', ad: 'AD', bonusAd: 'bonus AD', baseAd: 'base AD', maxHealth: 'maximum health', bonusHealth: 'bonus health',
  armor: 'armor', bonusArmor: 'bonus armor', mr: 'magic resist', bonusMr: 'bonus magic resist', maxMana: 'maximum mana',
  bonusMana: 'bonus mana', lethality: 'Lethality', critChance: 'critical strike chance', attackSpeed: 'attack speed',
  moveSpeed: 'move speed', targetMaxHealth: "target's maximum health", targetCurrentHealth: "target's current health",
  targetMissingHealth: "target's missing health", holderMissingHealth: 'missing health',
};
/** Stats a ratio reads "per point" (shown as "× 1.5 per Lethality") instead of as a percentage. */
const PER_POINT: ReadonlySet<RatioStat> = new Set(['lethality', 'critChance', 'attackSpeed']);
const fmt = (x: number): string => {
  const a = Math.abs(x);
  const v = a >= 100 ? Math.round(x) : a >= 10 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100;
  return String(Object.is(v, -0) ? 0 : v);
};
const pct = (c: number): string => `${fmt(c * 100)}%`;

function at(arr: number[] | undefined, idx: number, fallback = 0): number {
  if (!arr || arr.length === 0) return fallback;
  return arr[idx < arr.length ? idx : arr.length - 1] ?? fallback;
}
const coeffAt = (c: number | number[], idx: number) => (typeof c === 'number' ? c : at(c, idx));

// ---------------------------------------------------------------- the calculator

interface Amp { key: string; percent: number; full: number; appliesTo: string; source: string; averaged: boolean; window?: { below?: number; above?: number }; duration?: number;
  activation?: { afterHits: number; from: 'attacks' | 'attacksOrAbilities'; includesTrigger?: boolean } }
interface Scope { family: 'attack' | 'ability' | 'proc'; ultimate?: boolean; damageType: 'physical' | 'magic' | 'true'; critShare: number }

export function buildDamageReport(input: CalcInput): DamageReport {
  const { kit, target, items } = input;
  /** the stat sheet; the combo swaps it when stacking rune stats change (applySheet) */
  let d = input.d;
  const warnings = [...input.warnings];
  const maxHp = Math.max(0, target.maxHealth);
  const hp0 = maxHp * Math.max(0, Math.min(100, target.currentHealthPercent ?? 100)) / 100;
  const dr = Math.max(0, Math.min(100, target.damageReductionPercent ?? 0)) / 100;
  const ranged = kit.attackType === 'ranged';

  // ---- crit, item / rune penetration and shred, amplifiers: everything that reads the sheet `d`
  const owned = items.filter((it) => !it.notOwnable);
  const combinePct = (a: number, b: number) => 100 - (100 - a) * (100 - Math.min(100, b)) / 100;   // percent effects stack multiplicatively (wiki)
  const live = (it: CalcItem, ref: string, ef: Effect) => !it.suppressed.has(ref) && !it.suppressed.has(`${ref}/${ef.id}`);
  /** a holder-health condition (Last Stand, Absolute Focus) holds at the request's holder health (input.S.holderHealthPercent) */
  const holderOk = (ef: Effect) => (ef.onlyBelowHolderHealthPercent === undefined && ef.onlyAboveHolderHealthPercent === undefined)
    || holderWindowShare(input.S, ef.onlyBelowHolderHealthPercent, ef.onlyAboveHolderHealthPercent) > 0;
  let critChance = 0, critFactor = 1, critShare = 0, critText = '';
  let effArmor = 0, effMr = 0;
  let mult = { physical: 1, magic: 1, true: 1 };
  let amps: Amp[] = [];
  /** set during the combo: the activation amplifiers switched on so far (by key); null outside the combo */
  let comboActive: Set<string> | null = null;
  const applySheet = (first: boolean) => {
    critChance = d.critChance;            // already min(1, chance) on the sheet
    critFactor = input.crit === 'none' ? 1 : input.crit === 'always' ? d.critMultiplier : 1 + critChance * (d.critMultiplier - 1);
    critShare = input.crit === 'none' ? 0 : input.crit === 'always' ? 1 : critChance * d.critMultiplier / critFactor;
    critText = input.crit === 'always' ? `× ${fmt(d.critMultiplier)} (critical strike)` : input.crit === 'expected' && critChance > 0 ? `× ${fmt(critFactor)} (expected crit: ${pct(critChance)} chance, ${pct(d.critMultiplier)} damage)` : '';
    let shredArmorPct = 0, shredArmorFlat = 0, shredMrPct = 0, shredMrFlat = 0;
    let penArmorPct = d.armorPenPercent, lethality = d.lethality, penMrPct = d.magicPenPercent, penMrFlat = d.magicPenFlat;
    amps = [];
    for (const it of owned) for (const p of it.model?.passives ?? []) for (const ef of p.effects) {
      if (!live(it, p.ref, ef) || !holderOk(ef)) continue;
      if ((ef.beneficiary ?? 'self') === 'ally' || ef.beneficiary === 'oneAlly') continue;
      if (ef.type === 'penetration') {
        const amount = resolveAmount(ef.amount, kit, d, input.S, it.model?.tunables, it.tun).value;
        const up = resolveNum(ef.uptime, 1, kit, it.model?.tunables, it.tun, input.S);
        const v = Math.max(0, amount * up);
        if (!(v > 0)) continue;
        switch (ef.kind) {
          case 'armorShredPercent': shredArmorPct = combinePct(shredArmorPct, v); break;
          case 'armorShredFlat': shredArmorFlat += v; break;
          case 'mrShredPercent': shredMrPct = combinePct(shredMrPct, v); break;
          case 'mrShredFlat': shredMrFlat += v; break;
          case 'armorPenPercent': penArmorPct = combinePct(penArmorPct, v); break;
          case 'magicPenPercent': penMrPct = combinePct(penMrPct, v); break;
          case 'lethality': lethality += v; break;
          case 'magicPenFlat': penMrFlat += v; break;
        }
        const why = ef.ramp ? `at full stacks (${ef.ramp.stacks})` : up < 1 ? `× ${pct(up)} uptime (the ${it.rune ? 'rune' : 'item'}'s modelled average; set the tunable to 1 for the active state)` : '';
        if (why && first) warnings.push(`${it.name}: ${ef.label} applied ${why}.`);
      } else if (ef.type === 'damageAmp') {
        const percent = Math.max(0, resolveAmount(ef.percent, kit, d, input.S, it.model?.tunables, it.tun).value);
        const up = resolveNum(ef.uptime, 1, kit, it.model?.tunables, it.tun, input.S);
        if (!(percent * (ef.activation ? 1 : up) > 0)) continue;
        const averaged = up < 1 || (typeof ef.percent === 'object' && ef.percent !== null && '$t' in ef.percent);
        amps.push({ key: `${it.itemId}|${p.ref}|${ef.id}`, percent: percent * up, full: percent, appliesTo: ef.appliesTo, source: it.name, averaged,
          window: { below: ef.onlyBelowTargetHealthPercent, above: ef.onlyAboveTargetHealthPercent }, ...(ef.activation ? { activation: ef.activation } : {}), ...(ef.duration !== undefined ? { duration: ef.duration } : {}) });
        if (first && ef.activation) warnings.push(`${it.name}: ${ef.label} is applied at its modelled average (${fmt(percent * up)}%) on the ability and attack lines; the combo switches it on in full (${fmt(percent)}%) ${ef.activation.includesTrigger ? 'with' : 'after'} the ${ordinal(ef.activation.afterHits)} ${ef.activation.from === 'attacks' ? 'basic attack' : 'attack or ability'}${ef.duration !== undefined ? ` for ${fmt(ef.duration)} s of the combo's clock` : ''}.`);
        else if (first && averaged) warnings.push(`${it.name}: ${ef.label} applied at the ${it.rune ? 'rune' : 'item'}'s modelled average (${fmt(percent * up)}%); set its tunables for a particular state.`);
      }
    }
    effArmor = effectiveResistance(target.armor, shredArmorPct, shredArmorFlat, penArmorPct, lethality);
    effMr = effectiveResistance(target.magicResist, shredMrPct, shredMrFlat, penMrPct, penMrFlat);
    mult = { physical: resistanceMultiplier(effArmor), magic: resistanceMultiplier(effMr), true: 1 };
  };
  applySheet(true);

  /** Amplifier multiplier for a line at target health `hp`, and the words for the formula. */
  const ampFor = (sc: Scope, hp: number): { m: number; text: string[] } => {
    let m = 1; const text: string[] = [];
    const hpPct = maxHp > 0 ? hp / maxHp * 100 : 0;
    for (const a of amps) {
      if (a.window?.below !== undefined && !(hpPct < a.window.below)) continue;
      if (a.window?.above !== undefined && !(hpPct > a.window.above)) continue;
      // an amplifier with an activation: its average on the static lines, all or nothing in the combo
      const P = a.activation && comboActive ? (comboActive.has(a.key) ? a.full : 0) : a.percent;
      let f = 0;
      switch (a.appliesTo) {
        case 'all': f = P; break;
        case 'attacks': f = sc.family === 'attack' ? P : 0; break;
        case 'abilities': f = sc.family === 'ability' ? P : 0; break;
        case 'physical': f = sc.damageType === 'physical' ? P : 0; break;
        case 'magic': f = sc.damageType === 'magic' ? P : 0; break;
        case 'ultimate': f = sc.ultimate ? P : 0; break;
        case 'crits': f = P * sc.critShare; break;
      }
      if (f > 0) { m *= 1 + f / 100; text.push(`× ${fmt(1 + f / 100)} (${a.source})`); }
    }
    return { m, text };
  };
  const mitigate = (raw: number, type: 'physical' | 'magic' | 'true', sc: Scope, hp: number): { after: number; text: string } => {
    const amp = ampFor(sc, hp);
    const after = raw * mult[type] * amp.m * (1 - dr);
    const parts = [type === 'true' ? 'true damage' : `× ${fmt(mult[type])} (${type === 'physical' ? `${fmt(effArmor)} armor` : `${fmt(effMr)} magic resist`} after reduction and penetration)`, ...amp.text];
    if (dr > 0) parts.push(`× ${fmt(1 - dr)} (damage reduction)`);
    return { after, text: parts.join(' ') };
  };

  /** Value of a ratio stat with the dummy's health at `hp`. */
  const statValue = (stat: RatioStat, hp: number): number => {
    switch (stat) {
      case 'targetMaxHealth': return maxHp;
      case 'targetCurrentHealth': return hp;
      case 'targetMissingHealth': return Math.max(0, maxHp - hp);
      default: return ratioStatValue(stat, d, input.S);
    }
  };
  const ratioTerm = (r: Ratio, idx: number, hp: number): { v: number; text: string } => {
    let c = coeffAt(r.coeff, idx);
    let extra = '';
    if (r.coeffScaling) for (const cs of r.coeffScaling) {
      const k = coeffAt(cs.coeff, idx);
      c += k * statValue(cs.stat, hp);
      extra += ` (+${PER_POINT.has(cs.stat) ? fmt(k) : pct(k)} per ${PER_POINT.has(cs.stat) ? '' : '1 '}${RATIO_WORDS[cs.stat]})`;
    }
    const sv = statValue(r.stat, hp);
    const v = c * sv;
    const coeffText = PER_POINT.has(r.stat) ? `${fmt(c)} × ${RATIO_WORDS[r.stat]}` : `${pct(c)}${extra} ${RATIO_WORDS[r.stat]}`;
    return { v, text: `${coeffText} (${fmt(v)})` };
  };

  // ---- one line of a kit part (ability or champion passive)
  const kitLine = (part: XPart, idx: number, label: string, family: Scope['family'], ultimate: boolean, hp: number, hits: number): DamageLine => {
    const terms: string[] = [];
    let v = at(part.base, idx);
    if (v !== 0 || !part.ratios.length) terms.push(fmt(v));
    for (const r of part.ratios) { const t = ratioTerm(r, idx, hp); v += t.v; terms.push(t.text); }
    // A part the kit stores net of the basic attack it empowers (its `blend` says so: Vi E, Viktor Q, Zaahen Q) gets the
    // attack's own 100% AD back, so the line is the tooltip's number. (Parts net of an attack they REPLACE stay as stored.)
    const withAttack = part.kind === 'damage' && NET_OF_EMPOWERED_ATTACK.test(part.blend ?? '');
    if (withAttack) { v += d.AD; terms.push(`100% AD of the empowered attack (${fmt(d.AD)})`); }
    let formula = terms.join(' + ');
    let raw = v;
    if (hits !== 1) { raw *= hits; formula = `(${formula}) × ${fmt(hits)} hits`; }
    const kind = part.kind;
    const line: DamageLine = { label, kind, hits, raw: 0, afterMitigation: 0, formula: '' };
    if (kind === 'damage') {
      const type = part.damageType ?? (kit.adaptive === 'magic' ? 'magic' : 'physical');
      line.damageType = type;
      if (part.canCrit && critText) { raw *= critFactor; formula += ` ${critText}`; line.canCrit = true; }
      else if (part.canCrit) line.canCrit = true;
      const m = mitigate(raw, type, { family, ultimate, damageType: type, critShare: part.canCrit ? critShare : 0 }, hp);
      line.raw = raw; line.afterMitigation = m.after;
      formula = `${formula} = ${fmt(raw)}; ${m.text} = ${fmt(m.after)}`;
    } else {
      const hsp = 1 + d.healShieldPower;
      raw *= hsp;
      if (hsp !== 1) formula += ` × ${fmt(hsp)} (heal and shield power)`;
      line.raw = raw; line.afterMitigation = raw;
      formula = `${formula} = ${fmt(raw)}${part.recipient === 'ally' ? ' (on an ally)' : part.recipient === 'self' || part.recipient === undefined ? ' (on self)' : ''}`;
    }
    line.formula = formula;
    if (part.perSecond) {
      line.perSecond = true;
      if (part.duration !== undefined) { line.duration = part.duration; line.totalOverDuration = line.afterMitigation * part.duration; }
    } else if (part.duration !== undefined) line.duration = part.duration;
    if (part.variantOf !== undefined) line.variantOf = part.variantOf;
    if (part.blend !== undefined) line.blend = part.blend;
    if (part.hitShare !== undefined && part.hitShare !== 1) line.modelledHitShare = part.hitShare;
    const notes: string[] = [];
    if (part.appliesOnHit) notes.push('applies on-hit effects');
    if (withAttack) notes.push('includes the basic attack it empowers (100% AD), as the tooltip does');
    if (part.recipient === 'ally') notes.push('given to an ally');
    if (notes.length) line.notes = notes;
    return line;
  };
  const genLabel = (p: XPart, i: number, parts: XPart[]): string => {
    if (p.label) return p.label;
    const base = p.kind === 'damage' ? (p.perSecond ? 'Damage per second' : 'Damage')
      : p.kind === 'heal' ? (p.recipient === 'ally' ? 'Heal (ally)' : 'Heal') : (p.recipient === 'ally' ? 'Shield (ally)' : 'Shield');
    const same = parts.filter((q) => q.kind === p.kind && !!q.perSecond === !!p.perSecond && (q.recipient ?? '') === (p.recipient ?? '') && !q.label);
    return same.length > 1 ? `${base} ${same.indexOf(p) + 1}` : base;
  };
  const partsLines = (parts: XPart[], idx: number, family: Scope['family'], ultimate: boolean, hp: number, slot: AbilityDamage['slot']) => {
    const lines = parts.map((p, i) => kitLine(p, idx, genLabel(p, i, parts), family, ultimate, hp, at(typeof p.hits === 'number' ? [p.hits] : p.hits, idx, 1)));
    resolveVariants(parts, lines, hp, slot);
    return lines;
  };

  /**
   * Which alternative of each `variantOf` group one cast is (the kits' `variantCondition`, SPEC-damage.md §1):
   * - a step threshold (one alternative below X% of the target's health, the other above it): the one that holds;
   * - a linear missing-health scaling (minimum at 100%, maximum at X%, or 0%): the minimum line becomes the value at
   *   the dummy's health, interpolated by missing health and capped at X;
   * - stacks (Darius R, Tristana E): the request's `stacks` for that slot, interpolated between the two ends;
   *   without it, and for every other group (empowered, charge, position ...), the alternative with the larger
   *   `variantWeight` (the first on ties).
   * The counted line gets `counted: true`, the others `counted: false`.
   */
  const resolveVariants = (parts: XPart[], lines: DamageLine[], hp: number, slot: AbilityDamage['slot']) => {
    const groups = new Map<string, number[]>();
    parts.forEach((p, i) => { if (p.variantOf !== undefined) groups.set(p.variantOf, [...(groups.get(p.variantOf) ?? []), i]); });
    if (!groups.size) return;
    const w = variantWeights(parts);
    const hpPct = maxHp > 0 ? hp / maxHp * 100 : 0;
    for (const idxs of groups.values()) {
      const cond = (i: number) => parts[i].variantCondition ?? {};
      let pick: number | undefined;
      const below = idxs.find((i) => cond(i).targetHealthBelowPercent !== undefined);
      const above = idxs.find((i) => cond(i).targetHealthAbovePercent !== undefined);
      const stackIdx = idxs.filter((i) => cond(i).stacks !== undefined);
      const lerp = (lo: number, hi: number, t: number, why: string) => {
        const a = lines[lo], b = lines[hi];
        a.raw = a.raw + (b.raw - a.raw) * t;
        a.afterMitigation = a.afterMitigation + (b.afterMitigation - a.afterMitigation) * t;
        if (a.totalOverDuration !== undefined && b.totalOverDuration !== undefined) a.totalOverDuration = a.afterMitigation * (a.duration ?? 0);
        a.formula = `${a.formula}; ${why} → ${fmt(a.afterMitigation)}`;
        return lo;
      };
      if (below !== undefined && above !== undefined && idxs.length === 2) {
        const X = cond(below).targetHealthBelowPercent!, A = cond(above).targetHealthAbovePercent!;
        if (A >= 100 && X < 100) {
          // linear in missing health from the minimum (full health) to the maximum (X% health), capped there
          const t = Math.max(0, Math.min(1, (100 - hpPct) / (100 - X)));
          const extra = lines[above].afterMitigation > 0 ? (lines[below].afterMitigation / lines[above].afterMitigation - 1) * t * 100 : 0;
          pick = t <= 0 ? above : lerp(above, below, t, t >= 1 ? `+${fmt(extra)}%: the target is at ${fmt(hpPct)}% health, at or below the ${fmt(X)}% where the maximum is reached`
            : `+${fmt(extra)}% because the target is at ${fmt(hpPct)}% health (${fmt(t * 100)}% of the way from the minimum at full health to the maximum at ${fmt(X)}%)`);
        } else pick = hpPct < X ? below : above;            // a step threshold
      } else if (stackIdx.length >= 2 && input.stacks?.[slot] !== undefined) {
        const sorted = [...stackIdx].sort((x, y) => cond(x).stacks! - cond(y).stacks!);
        const lo = sorted[0], hi = sorted[sorted.length - 1];
        const s0 = cond(lo).stacks!, s1 = cond(hi).stacks!;
        const want = Math.max(s0, Math.min(s1, input.stacks[slot]!));
        pick = s1 > s0 ? lerp(lo, hi, (want - s0) / (s1 - s0), `at ${fmt(want)} stacks (from ${fmt(s0)} to ${fmt(s1)})`) : lo;
      }
      if (pick === undefined) { pick = idxs[0]; for (const i of idxs) if (w[i] > w[pick] + 1e-12) pick = i; }
      for (const i of idxs) lines[i].counted = i === pick;
    }
  };

  /**
   * Total enemy damage of a cast's lines: per-second lines over their duration, one line per variant group. A per-second
   * line without a duration (a toggle: Karthus E, Jinx Q, Anivia R) has no total of its own - it lasts as long as the
   * player keeps it on - so it is left out here and reported per second (AbilityDamage.toggle).
   */
  const castTotal = (lines: DamageLine[], parts: XPart[]): number => {
    let t = 0;
    lines.forEach((l, i) => {
      if (l.kind !== 'damage') return;
      const p = parts[i];
      if (p.recipient !== undefined && p.recipient !== 'enemy') return;
      if (l.counted === false) return;               // an alternative that is not this cast (resolveVariants)
      if (l.perSecond && l.totalOverDuration === undefined) return;
      t += l.perSecond ? l.totalOverDuration! : l.afterMitigation;
    });
    return t;
  };
  /** Enemy damage per second of a toggle's per-second lines (one line per variant group), after mitigation. */
  const toggleRate = (lines: DamageLine[], parts: XPart[]): number => {
    let t = 0;
    lines.forEach((l, i) => {
      const p = parts[i];
      if (l.kind !== 'damage' || !l.perSecond || l.totalOverDuration !== undefined) return;
      if (p.recipient !== undefined && p.recipient !== 'enemy') return;
      if (l.counted === false) return;
      t += l.afterMitigation;
    });
    return t;
  };

  // ---- abilities
  const slots: AbilitySlot[] = ['Q', 'W', 'E', 'R'];
  const abilityAt = (slot: AbilitySlot, hp: number) => {
    const a = kit.abilities[slot] as AbilityKit & { icon?: string };
    const rank = input.ranks[slot];
    const parts = a.parts as XPart[];
    const lines = rank > 0 ? partsLines(parts, rank - 1, 'ability', slot === 'R', hp, slot) : [];
    return { a, rank, parts, lines, total: rank > 0 ? castTotal(lines, parts) : 0 };
  };
  const quality = (a: { parts: XPart[]; notes?: string[] }): AbilityDamage['quality'] => {
    if (!a.parts.length) return 'not-modelled';
    if (kit.parseQuality === 'fallback') return 'approximate';
    if (a.parts.some((p) => p.blend !== undefined)) return 'approximate';
    if ((a.notes ?? []).some((n) => /^approximate:|blend|average|midpoint|assum|equivalent|expressed as/i.test(n))) return 'approximate';
    return 'exact';
  };
  const abilities: AbilityDamage[] = [];
  const passive = kit.passive as (ChampionKit['passive'] & { icon?: string }) | undefined;
  const passiveParts = (passive?.parts ?? []) as XPart[];
  const passiveIdx = Math.max(0, Math.min(17, input.level - 1));
  const passiveFamily: Scope['family'] = passive?.trigger === 'onHit' ? 'attack' : 'ability';
  if (passive && passiveParts.some((p) => p.kind === 'damage' || p.kind === 'heal' || p.kind === 'shield')) {
    const lines = partsLines(passiveParts, passiveIdx, passiveFamily, false, hp0, 'P');
    const total = castTotal(lines, passiveParts);
    const notes = [passive.trigger === 'onHit' ? 'on every basic attack' : passive.trigger === 'onAbility' ? 'after each damaging ability' : passive.trigger === 'perSecond' ? 'per second' : 'not triggered in the fight model'];
    abilities.push({ slot: 'P', name: passive.name, rank: input.level, maxRank: 18, lines, totalAfterMitigation: total,
      percentOfCurrentHealth: hp0 > 0 ? total / hp0 * 100 : 0, quality: quality({ parts: passiveParts, notes: passive.notes }), notes,
      ...(passive.icon ? { icon: passive.icon } : {}) });
  }
  for (const slot of slots) {
    const { a, rank, parts, lines, total } = abilityAt(slot, hp0);
    const notes: string[] = [];
    let cooldown: number | undefined;
    if (rank > 0) {
      const base = at(a.cooldown, rank - 1);
      if (base < 599) {
        const haste = a.cooldownIgnoresHaste ? 0 : d.abilityHaste + (slot === 'R' ? d.ultimateHaste : d.basicAbilityHaste);
        cooldown = base * 100 / (100 + Math.max(-50, haste));
      } else notes.push('passive: never cast');
    } else notes.push('not learned at this level');
    let cost: AbilityDamage['cost'];
    if (rank > 0) {
      const amount = at(a.cost, rank - 1);
      const perSec = a.costPerSecond ? at(a.costPerSecond, rank - 1) : 0;
      const resource = a.costType === 'mana' ? 'Mana' : a.costType === 'energy' ? 'Energy' : a.costType === 'health' ? 'Health' : a.costType === 'other' ? kit.resource : '';
      let healthCost: number | undefined;
      const hc = (a as AbilityKit & { healthCost?: { base?: number[]; ratios?: Ratio[]; percentCurrent?: number[] } }).healthCost;
      if (hc) {
        healthCost = at(hc.base, rank - 1);
        for (const r of hc.ratios ?? []) healthCost += coeffAt(r.coeff, rank - 1) * ratioStatValue(r.stat, d, input.S);
        healthCost += at(hc.percentCurrent, rank - 1) / 100 * d.health;
        notes.push('health cost at full health');
      }
      if (resource && (amount > 0 || perSec > 0)) cost = { amount: perSec > 0 && !(amount > 0) ? perSec : amount, resource, ...(perSec > 0 && !(amount > 0) ? { perSecond: true } : {}), ...(healthCost !== undefined ? { healthCost } : {}) };
      else if (healthCost !== undefined) cost = { amount: 0, resource: 'Health', healthCost };
    }
    if (a.isToggle) notes.push('toggle: its per-second damage lasts while it is on and is not in the total');
    if (a.attackModifier) notes.push(`delivered by the next ${a.attackModifier.attacks === 1 ? 'basic attack' : `${a.attackModifier.attacks} basic attacks`}`);
    if (a.targeting !== 'single') notes.push(a.maxTargets === 1 ? 'hits one enemy' : a.maxTargets ? `hits up to ${a.maxTargets} enemies; numbers are per enemy` : 'area: numbers are per enemy hit');
    abilities.push({ slot, name: a.name, rank, maxRank: a.maxRank, ...(cooldown !== undefined ? { cooldown } : {}), ...(cost ? { cost } : {}),
      lines, totalAfterMitigation: total, percentOfCurrentHealth: hp0 > 0 ? total / hp0 * 100 : 0, quality: quality(a), ...(notes.length ? { notes } : {}),
      ...(a.isToggle && rank > 0 ? { toggle: { damagePerSecond: toggleRate(lines, parts) } } : {}),
      ...(a.icon ? { icon: a.icon } : {}) });
  }

  // ---- item procs
  interface Proc { itemId: number; name: string; ef: Extract<Effect, { type: 'damage' }>; passiveKind: 'passive' | 'active'; model?: ItemModel; tun?: Record<string, number>; rune?: boolean; ref: string }
  const procs: Proc[] = [];
  for (const it of owned) for (const p of it.model?.passives ?? []) for (const ef of p.effects) {
    if (ef.type !== 'damage' || !live(it, p.ref, ef)) continue;
    if ((ef.beneficiary ?? 'self') === 'ally' || ef.beneficiary === 'oneAlly') continue;
    procs.push({ itemId: it.itemId, name: it.name, ef, passiveKind: p.kind, model: it.model, tun: it.tun, ...(it.rune ? { rune: true } : {}), ref: p.ref });
  }
  /** "15 + 15% AP (30)" for an item amount (base by level or melee / ranged, ratios, cap, scale); the value when it is a tunable. */
  const amountText = (a: Extract<Effect, { type: 'damage' }>['amount'], value: number, tunables: Record<string, Tunable> | undefined, tun: Record<string, number> | undefined): string => {
    if (typeof a !== 'object' || a === null) return fmt(value);
    const src = ranged && a.ranged !== undefined ? a.ranged : a.base;
    const base = typeof src === 'number' ? src : Array.isArray(src) && src.length ? src[Math.min(src.length - 1, input.level - 1)] : 0;
    const parts: string[] = [];
    if (base !== 0 || !(a.ratios ?? []).length) parts.push(fmt(base));
    for (const r of a.ratios ?? []) {
      const c = ranged && r.rangedCoeff !== undefined ? r.rangedCoeff : r.coeff;
      if (c === 0) continue;
      const v = c * statValue(r.stat, hp0);
      parts.push(PER_POINT.has(r.stat) ? `${fmt(c)} × ${RATIO_WORDS[r.stat]} (${fmt(v)})` : `${pct(c)} ${RATIO_WORDS[r.stat]} (${fmt(v)})`);
    }
    let text = parts.join(' + ') || '0';
    if (a.cap !== undefined) text = `min(${text}, ${fmt(resolveNum(a.cap, Infinity, kit, tunables, tun, input.S))})`;
    if (a.scale !== undefined) text = `(${text}) × ${fmt(resolveNum(a.scale, 1, kit, tunables, tun, input.S))}`;
    return Math.abs(value) > 1e-9 && text === '0' ? fmt(value) : text;
  };

  const procLine = (pr: Proc, hp: number): DamageLine => {
    const ef = pr.ef;
    const tunables = pr.model?.tunables as Record<string, Tunable> | undefined;
    const S = { ...input.S, target: { ...input.S.target, avgHealthPercent: maxHp > 0 ? hp / maxHp * 100 : 0 } };
    const { value: amount } = resolveAmount(ef.amount, kit, d, S, tunables, pr.tun);
    const terms: string[] = [amountText(ef.amount, amount, tunables, pr.tun)];
    let raw = amount;
    if (ef.targetHealth) {
      const coeff = ranged && ef.targetHealth.rangedCoeff !== undefined ? ef.targetHealth.rangedCoeff : ef.targetHealth.coeff;
      const v = coeff * statValue(ef.targetHealth.stat, hp);
      raw += v;
      terms.push(`${pct(coeff)} ${RATIO_WORDS[ef.targetHealth.stat]} (${fmt(v)})`);
    }
    let formula = amount === 0 && terms.length > 1 ? terms.slice(1).join(' + ') : terms.join(' + ');
    if (ef.missingHealthAmp !== undefined) {
      const amp = resolveNum(ef.missingHealthAmp, 0, kit, tunables, pr.tun, input.S);
      const missing = maxHp > 0 ? Math.max(0, 1 - hp / maxHp) : 0;
      raw *= 1 + amp * missing;
      formula = `(${formula}) × ${fmt(1 + amp * missing)} (target missing ${pct(missing)} health)`;
    }
    if (ef.canCrit && critText) { raw *= critFactor; formula += ` ${critText}`; }
    const family: Scope['family'] = 'proc';
    const dt = resolveDamageType(ef.damageType, kit, d);
    const m = mitigate(raw, dt, { family, damageType: dt, critShare: ef.canCrit ? critShare : 0 }, hp);
    const line: DamageLine = { label: ef.label, kind: 'damage', damageType: dt, hits: 1, raw, afterMitigation: m.after,
      formula: `${formula} = ${fmt(raw)}; ${m.text} = ${fmt(m.after)}` };
    if (ef.canCrit) line.canCrit = true;
    const notes: string[] = [triggerWords(ef.trigger, pr.passiveKind, (n) => (n === undefined ? 0 : resolveNum(n, 0, kit, tunables, pr.tun, input.S)))];
    if (ef.damageType === 'adaptive') notes.push(`adaptive: ${dt} (${dt === 'physical' ? 'more bonus attack damage than ability power' : dt === 'magic' ? 'more ability power than bonus attack damage' : ''}${d.bonusAD === d.AP ? `; a tie goes to ${kit.name}'s adaptive type` : ''})`);
    if (ef.onlyBelowHolderHealthPercent !== undefined || ef.onlyAboveHolderHealthPercent !== undefined) notes.push(`only while your health is ${ef.onlyBelowHolderHealthPercent !== undefined ? `below ${fmt(ef.onlyBelowHolderHealthPercent)}%` : `above ${fmt(ef.onlyAboveHolderHealthPercent!)}%`} (now ${fmt(input.S.holderHealthPercent ?? 100)}%${holderOk(ef) ? '' : ': not counted in the combo'})`);
    if (ef.onlyBelowTargetHealthPercent !== undefined) notes.push(`only against a target below ${fmt(ef.onlyBelowTargetHealthPercent)}% health`);
    if (ef.onlyAboveTargetHealthPercent !== undefined) notes.push(`only against a target above ${fmt(ef.onlyAboveTargetHealthPercent)}% health`);
    if (ef.trigger.kind === 'perSecond') { line.perSecond = true; }
    if (ef.duration) { line.duration = ef.duration; notes.push(`total over ${fmt(ef.duration)} s`); }
    if (ef.aoe) notes.push('area: per enemy hit');
    if (ef.secondaryTargetsOnly) notes.push('only enemies other than the one attacked');
    if (typeof ef.amount === 'object' && ef.amount !== null && 'scale' in ef.amount && ef.amount.scale !== undefined) notes.push(`scaled by a tunable of the ${pr.rune ? 'rune' : 'item'} (a modelled count)`);
    line.notes = notes;
    return line;
  };
  const itemProcs: DamageReport['itemProcs'] = [];
  const runeProcs: DamageReport['runeProcs'] = [];
  for (const pr of procs) {
    if (pr.rune) {
      let row = runeProcs.find((x) => x.runeId === pr.itemId);
      if (!row) { row = { runeId: pr.itemId, name: pr.name, lines: [] }; runeProcs.push(row); }
      row.lines.push(procLine(pr, hp0));
      continue;
    }
    let row = itemProcs.find((x) => x.itemId === pr.itemId);
    if (!row) { row = { itemId: pr.itemId, name: pr.name, lines: [] }; itemProcs.push(row); }
    row.lines.push(procLine(pr, hp0));
  }

  // ---- auto attack
  type Src = { source: SimSource; sourceId?: number; procId?: string; kind?: 'hit' | 'proc' | 'dot' | 'active' };
  /** stable id of a proc for the UI's animations: rune:<id>, item:<id>:<effect id> */
  const procIdOf = (pr: Proc) => (pr.rune ? `rune:${pr.itemId}` : `item:${pr.itemId}:${pr.ef.id}`);
  const autoAt = (hp: number) => {
    const raw = d.AD * critFactor;
    const m = mitigate(raw, 'physical', { family: 'attack', damageType: 'physical', critShare }, hp);
    const onHit: DamageLine[] = [];
    const onHitSrc: Src[] = [];
    if (d.onHitDamage > 0) {
      const mm = mitigate(d.onHitDamage, 'magic', { family: 'attack', damageType: 'magic', critShare: 0 }, hp);
      onHit.push({ label: 'On-hit damage (stats)', kind: 'damage', damageType: 'magic', hits: 1, raw: d.onHitDamage, afterMitigation: mm.after, formula: `${fmt(d.onHitDamage)}; ${mm.text} = ${fmt(mm.after)}` });
      onHitSrc.push({ source: 'A', procId: 'stats:onhit', kind: 'proc' });
    }
    if (passive?.trigger === 'onHit') {
      const pl = partsLines(passiveParts, passiveIdx, 'attack', false, hp, 'P');
      pl.forEach((l) => { l.label = `${passive.name}: ${l.label}`; });
      for (const l of pl.filter((x) => x.kind === 'damage' && x.counted !== false)) { onHit.push(l); onHitSrc.push({ source: 'P', procId: 'passive:onhit', kind: 'proc' }); }
    }
    for (const pr of procs) if (pr.ef.trigger.kind === 'onHit' && pr.ef.trigger.everyN === undefined && !pr.ef.secondaryTargetsOnly && holderOk(pr.ef)) {
      onHit.push(procLine(pr, hp)); onHitSrc.push({ source: pr.rune ? 'rune' : 'item', sourceId: pr.itemId, procId: procIdOf(pr), kind: 'proc' });
    }
    const total = m.after + onHit.reduce((s, l) => s + l.afterMitigation, 0);
    return { raw, afterMitigation: m.after, formula: m.text, onHit, onHitSrc, total };
  };
  const auto0 = autoAt(hp0);

  // ---- the step engine, shared by the combo and the fight simulation (SPEC-dps.md §1)
  // what the report shows outside the combo (the static sheet), before the combo may swap it
  const staticMitigation = { physical: mult.physical * (1 - dr), magic: mult.magic * (1 - dr), effectiveArmor: effArmor, effectiveMagicResist: effMr };
  const staticCrit = critChance;
  const used = new Set<Proc>();
  let hp = hp0, autos = 0, lastWasAbility = false;
  /** the target's health before the step is inside the proc's health window (Dark Harvest) */
  const windowOk = (pr: Proc, hpNow: number) => {
    const pctNow = maxHp > 0 ? hpNow / maxHp * 100 : 0;
    if (pr.ef.onlyBelowTargetHealthPercent !== undefined && !(pctNow < pr.ef.onlyBelowTargetHealthPercent)) return false;
    if (pr.ef.onlyAboveTargetHealthPercent !== undefined && !(pctNow > pr.ef.onlyAboveTargetHealthPercent)) return false;
    return true;
  };
  // The clock (seconds from the start). Combo: a basic attack takes 1 ÷ attack speed, an ability cast the fight
  // model's minimum spacing between casts (CONSTANTS.MIN_CAST_INTERVAL); the simulation sets it to its own time. It
  // times charge-ups (Grasp), cooldowns of rune and item procs, and amplifier durations (First Strike's 3 s).
  let clock = 0;
  const stepSeconds = (tok: ComboToken) => (tok === 'A' ? 1 / Math.max(0.1, d.attackSpeed) : CONSTANTS.MIN_CAST_INTERVAL);
  const cdOf = (pr: Proc, n: Num | undefined) => (n === undefined ? 0 : resolveNum(n, 0, kit, pr.model?.tunables, pr.tun, input.S));
  // onImmobilize: the ability's `cc` (kit data); without it the first damaging ability is taken as the immobilising one
  const ccKnown = kit.hasImmobilize !== undefined || (['Q', 'W', 'E', 'R'] as const).some((sl) => abilityImmobilizes(kit, sl) !== undefined);
  let immobilizeAssumed = false;
  const immobilizes = (slot: ComboToken) => {
    if (slot === 'A') return false;
    if (ccKnown) return abilityImmobilizes(kit, slot) === true;
    if (!immobilizeAssumed) { immobilizeAssumed = true; return true; }
    return false;
  };
  const nextReady = new Map<Proc, number>();
  const onceProc = (pr: Proc, when: 'auto' | 'ability' | 'ultimate', afterAbility: boolean, firstAuto: boolean, slot: ComboToken): boolean => {
    const t = pr.ef.trigger;
    if (pr.passiveKind === 'active') return false;
    if (!windowOk(pr, hp)) return false;
    if (t.kind === 'onImmobilize') {
      // every immobilising cast, its cooldown on the clock
      if (when === 'auto' || clock + 1e-9 < (nextReady.get(pr) ?? 0) || !immobilizes(slot)) return false;
      nextReady.set(pr, clock + (cdOf(pr, t.cooldown) || Infinity));
      return true;
    }
    // a proc with a cooldown re-arms on the clock (Comet 8 s at level 18, Scorch, Sheen's 1.5 s); without one it fires
    // once per combo / simulation
    const cd = 'cooldown' in t && t.cooldown !== undefined ? cdOf(pr, t.cooldown) : 0;
    if (cd > 0 ? clock + 1e-9 < (nextReady.get(pr) ?? 0) : used.has(pr)) return false;
    let fits = false;
    switch (t.kind) {
      case 'spellblade': fits = when === 'auto' && afterAbility; break;
      case 'energized': fits = when === 'auto' && firstAuto; break;
      case 'onAbilityHit': fits = when !== 'auto'; break;
      case 'onUltimate': fits = when === 'ultimate'; break;
      case 'periodic': fits = !pr.ef.aoe; break;
      case 'oncePerFight': fits = when === 'auto' && ONCE_ON_FIRST_AUTO.has(pr.name); break;
      default: fits = false;
    }
    if (fits) { used.add(pr); if (cd > 0) nextReady.set(pr, clock + cd); }
    return fits;
  };
  // Separate hits landed so far: basic attacks, and damaging ability casts. The `afterHits` procs (Electrocute: the
  // third attack or ability; Press the Attack: the third attack; Grasp / Aery: the first) fire on the step that lands
  // their hit - again only after their cooldown on the clock and `hits` more hits, never before their charge-up
  // (Grasp: 4 s) - and a health window delays them to the first hit that starts inside it (Dark Harvest: below 50%).
  // `firstAttacksAfterCooldown` procs ride on the first N attacks; `atFullStacks` procs on every hit once the stacks are
  // full. Activation amplifiers (First Strike, Press the Attack) switch on with their hit and off after their duration.
  // Stacking rune stats (comboRamps) are read at the stacks reached before the step.
  let attackHits = 0, castHits = 0, physicalCastHits = 0;
  const sinceProc = new Map<Proc, { a: number; c: number; pc: number }>();
  const afterPending = new Set<Proc>();
  const ramps = input.comboRamps ?? [];
  let rampStacks = ramps.map(() => -1);
  const hitsFor = (from: 'attacks' | 'attacksOrAbilities' | 'physicalHits', a: number, c: number, pc: number) => from === 'attacks' ? a : from === 'physicalHits' ? a + pc : a + c;
  const stacksOf = (rp: Ramp) => { const rt = rampRates(rp); return Math.min(rp.stacks, attackHits * rt.attack + (rp.hits === 'physicalHits' ? physicalCastHits : rp.hits === 'attacks' ? 0 : castHits) * rt.ability); };
  comboActive = new Set();
  const activeUntil = new Map<string, number>();
  const activate = (a: number, c: number, includesTriggerOnly: boolean | undefined) => {
    let changed = false;
    for (const amp of amps) {
      if (!amp.activation || comboActive!.has(amp.key) || activeUntil.has(amp.key)) continue;
      if (includesTriggerOnly !== undefined && !!amp.activation.includesTrigger !== includesTriggerOnly) continue;
      if (hitsFor(amp.activation.from, a, c, 0) >= amp.activation.afterHits) {
        comboActive!.add(amp.key); changed = true;
        activeUntil.set(amp.key, amp.duration !== undefined ? clock + amp.duration : Infinity);
      }
    }
    return changed;
  };
  const expire = () => { for (const [k, until] of activeUntil) if (clock > until + 1e-9) comboActive!.delete(k); };
  const procSrc = (pr: Proc): Src => ({ source: pr.rune ? 'rune' : 'item', sourceId: pr.itemId, procId: procIdOf(pr), kind: 'proc' });

  interface StepPart { source: SimSource; sourceId?: number; label: string; damage: number; damageType: 'physical' | 'magic' | 'true'; crit?: boolean; procId?: string; kind?: 'hit' | 'proc' | 'dot' | 'active' }
  interface StepDot { source: SimSource; sourceId?: number; label: string; perSecond: number; duration: number; damageType: 'physical' | 'magic' | 'true'; procId?: string }
  /**
   * One step: a basic attack ('A') or a cast of an ability at the target's current health `hp` and the current clock.
   * `split`: the simulation's form - damage over time (an ability's per-second lines with a duration, a proc's burn)
   * comes back as `dots` to tick on the clock instead of being counted at once (the combo counts it at once).
   * `empowered`: abilities whose parts this attack delivers (attackModifier, simulation only).
   */
  const doStep = (tok: ComboToken, split: boolean, empowered: AbilitySlot[] = []): { parts: StepPart[]; dots: StepDot[]; what: string[]; isHit: boolean; rank: number } => {
    expire();
    // stacking rune stats: the sheet at the stacks reached before this step
    if (ramps.length && input.sheetAt) {
      const want = ramps.map((rp) => {
        const rate = rp.perAttack !== undefined || rp.perAbility !== undefined ? { attack: rp.perAttack ?? 0, ability: rp.perAbility ?? 0 } : { attack: 1 / Math.max(1e-9, rp.hitsPerStack), ability: rp.hits === 'attacks' ? 0 : 1 / Math.max(1e-9, rp.hitsPerStack) };
        return Math.min(rp.stacks, attackHits * rate.attack + (rp.hits === 'physicalHits' ? physicalCastHits : rp.hits === 'attacks' ? 0 : castHits) * rate.ability);
      });
      if (want.some((x, i) => Math.abs(x - rampStacks[i]) > 1e-9)) { rampStacks = want; d = input.sheetAt(want).d; applySheet(false); }
    }
    const parts: StepPart[] = [], dots: StepDot[] = [];
    const what: string[] = [];
    const hpBefore = hp, t0 = clock;
    const crit = input.crit === 'always' ? { crit: true } : {};
    const addLine = (l: DamageLine, src: Src) => { if (l.afterMitigation > 0) parts.push({ kind: 'hit', ...src, label: l.label, damage: l.afterMitigation, damageType: l.damageType ?? 'physical', ...(l.canCrit ? crit : {}) }); };
    const addProc = (pr: Proc, hpNow: number) => {
      const l = procLine(pr, hpNow);
      what.push(pr.name);
      if (split && pr.ef.duration && pr.ef.duration > 0) { const { kind: _k, ...src } = procSrc(pr); void _k; dots.push({ ...src, label: `${pr.name}: ${l.label}`, perSecond: l.afterMitigation / pr.ef.duration, duration: pr.ef.duration, damageType: l.damageType ?? 'magic' }); }
      else addLine({ ...l, label: `${pr.name}: ${l.label}` }, procSrc(pr));
    };
    // the enemy lines of a cast: instant, plus damage over time (counted at once, or split off as dots)
    const castLines = (slot: AbilitySlot | 'P', lines: DamageLine[], ps: XPart[], name: string) => {
      lines.forEach((l, i) => {
        if (l.kind !== 'damage' || l.counted === false) return;
        const p = ps[i];
        if (p.recipient !== undefined && p.recipient !== 'enemy') return;
        if (l.perSecond && l.totalOverDuration === undefined) return;      // a toggle: not part of a cast
        const label = `${name}: ${l.label}`;
        if (l.perSecond) {
          if (split) dots.push({ source: slot, label, perSecond: l.afterMitigation, duration: l.duration ?? 0, damageType: l.damageType ?? 'physical' });
          else parts.push({ source: slot, label, damage: l.totalOverDuration!, damageType: l.damageType ?? 'physical' });
        } else addLine({ ...l, label }, { source: slot });
      });
    };
    let isHit = false, rank = 0;
    if (tok === 'A') {
      isHit = true;
      const firstAuto = autos === 0;
      autos++;
      // activation amplifiers that include their trigger hit switch on before it lands
      activate(attackHits + 1, castHits, true);
      const a = autoAt(hp);
      if (a.afterMitigation > 0) parts.push({ source: 'A', label: 'Basic attack', damage: a.afterMitigation, damageType: 'physical', kind: 'hit', ...crit });
      a.onHit.forEach((l, i) => addLine(l, a.onHitSrc[i]));
      what.push('Basic attack');
      for (const sl of empowered) { const ab = abilityAt(sl, hp); castLines(sl, ab.lines, ab.parts, ab.a.name); what.push(`${sl} ${ab.a.name}`); }
      for (const pr of procs) {
        const t = pr.ef.trigger;
        if (t.kind === 'afterHits' || !holderOk(pr.ef)) continue;
        if (t.kind === 'firstAttacksAfterCooldown') {
          // the first N attacks: of the combo, or (simulation) after each cooldown on the clock
          const start = nextReady.get(pr);
          if (split) {
            if (start === undefined || clock + 1e-9 >= start) { nextReady.set(pr, clock + cdOf(pr, t.cooldown)); sinceProc.set(pr, { a: attackHits, c: 0, pc: 0 }); }
            if (attackHits - (sinceProc.get(pr)?.a ?? 0) < t.attacks && windowOk(pr, hp)) addProc(pr, hp);
          } else if (autos <= t.attacks && windowOk(pr, hp)) addProc(pr, hp);
          continue;
        }
        if (t.kind === 'atFullStacks') { if (t.on !== undefined && stacksOf(t.ramp) >= t.ramp.stacks - 1e-9 && windowOk(pr, hp)) addProc(pr, hp); continue; }
        if (t.kind === 'onHit' && t.everyN !== undefined && !pr.ef.secondaryTargetsOnly && autos % t.everyN === 0) addProc(pr, hp);
        else if (onceProc(pr, 'auto', lastWasAbility, firstAuto, tok)) addProc(pr, hp);
      }
      attackHits++;
      lastWasAbility = false;
    } else {
      let ab = abilityAt(tok, hp);
      rank = ab.rank;
      const damaging = ab.total > 0;
      isHit = damaging;
      if (damaging && activate(attackHits, castHits + 1, true)) ab = abilityAt(tok, hp);
      what.push(ab.a.isToggle && ab.rank > 0 ? `${tok} ${ab.a.name} (toggle on: ${fmt(toggleRate(ab.lines, ab.parts))} per second while it stays on, not counted)` : `${tok} ${ab.a.name}`);
      castLines(tok, ab.lines, ab.parts, ab.a.name);
      if (damaging) {
        if (ab.parts.some((p) => p.appliesOnHit)) { const a = autoAt(hp); a.onHit.forEach((l, i) => addLine(l, a.onHitSrc[i])); }
        if (passive?.trigger === 'onAbility') castLines('P', partsLines(passiveParts, passiveIdx, 'ability', false, hp, 'P'), passiveParts, passive.name);
        for (const pr of procs) {
          const k = pr.ef.trigger.kind;
          if (k === 'afterHits' || k === 'firstAttacksAfterCooldown' || !holderOk(pr.ef)) continue;
          if (k === 'atFullStacks') { const t = pr.ef.trigger as Extract<typeof pr.ef.trigger, { kind: 'atFullStacks' }>; if (t.on === 'attacksOrAbilities' && stacksOf(t.ramp) >= t.ramp.stacks - 1e-9 && windowOk(pr, hp)) addProc(pr, hp); continue; }
          if (k === 'onUltimate' && !(tok === 'R')) continue;
          if (onceProc(pr, tok === 'R' ? 'ultimate' : 'ability', false, false, tok)) addProc(pr, hp);
        }
        castHits++;
        if (ab.lines.some((l) => l.kind === 'damage' && l.damageType === 'physical' && l.counted !== false)) physicalCastHits++;
      } else if (tok === 'R') {
        for (const pr of procs) if (pr.ef.trigger.kind === 'onUltimate' && holderOk(pr.ef) && !(pr.ef.trigger as { requiresDamage?: boolean }).requiresDamage && onceProc(pr, 'ultimate', false, false, tok)) addProc(pr, hp);
      } else if (ab.rank > 0) {
        // a cast without damage can still immobilise (Leona's E is damaging; a pure stun is not)
        for (const pr of procs) if (pr.ef.trigger.kind === 'onImmobilize' && holderOk(pr.ef) && onceProc(pr, 'ability', false, false, tok)) addProc(pr, hp);
      }
      lastWasAbility = ab.rank > 0;
    }
    // afterHits procs: due when their hit count (since their last proc) is reached, ready on the clock (charge-up,
    // cooldown); they fire on a hit that starts inside their health window
    if (isHit) for (const pr of procs) {
      const t = pr.ef.trigger;
      if (t.kind !== 'afterHits' || pr.passiveKind === 'active' || !holderOk(pr.ef)) continue;
      const base = sinceProc.get(pr) ?? { a: 0, c: 0, pc: 0 };
      const count = hitsFor(t.from, attackHits - base.a, castHits - base.c, physicalCastHits - base.pc);
      if (count >= Math.max(1, t.hits)) afterPending.add(pr);
      const ready = nextReady.get(pr) ?? (t.chargeUp ?? 0);
      // a proc carried by basic attacks fires on an attack step only (Grasp waits for the next attack, not the next cast)
      const carries = t.from === 'attacks' ? tok === 'A' : true;
      if (afterPending.has(pr) && carries && t0 + 1e-9 >= ready && windowOk(pr, hpBefore)) {
        afterPending.delete(pr);
        sinceProc.set(pr, { a: attackHits, c: castHits, pc: physicalCastHits });
        const cd = cdOf(pr, t.cooldown);
        nextReady.set(pr, cd > 0 ? t0 + cd : t0);
        addProc(pr, hpBefore);
      }
    }
    // activation amplifiers that switch on after their trigger hit (Press the Attack)
    activate(attackHits, castHits, false);
    return { parts, dots, what, isHit, rank };
  };

  // ---- combo
  const order = comboOrder(input.ranks, input.skillOrder, abilities);
  const tokens = (input.combo && input.combo.length ? input.combo : order).map((t) => String(t).toUpperCase()).filter((t): t is ComboToken => /^[QWERA]$/.test(t));
  if (input.combo && tokens.length !== input.combo.length) warnings.push('combo: only the tokens Q, W, E, R and A are understood; the others were ignored.');
  let total = 0, overkill = 0, kills = hp0 <= 0;
  const steps: ComboStep[] = [];
  // (a simulation or a session starts from a fresh state: the combo is not played first)
  const comboState = input.sim || input.session ? undefined : true;
  if (comboState) for (const tok of tokens) {
    const t0 = clock;
    const st = doStep(tok, false);
    const dmg = st.parts.reduce((s, x) => s + x.damage, 0);
    clock += stepSeconds(tok);
    if (kills) { steps.push({ what: st.what.join(' + '), damage: dmg, remainingHealth: 0, afterKill: true, time: t0 }); overkill += dmg; continue; }
    total += dmg;
    hp -= dmg;
    if (hp <= 0) { kills = true; overkill += -hp; hp = 0; }
    steps.push({ what: st.what.join(' + '), damage: dmg, remainingHealth: hp, time: t0 });
  }

  // ---- the fight machine (SPEC-dps.md §1, SPEC-dummy-play.md §1): the same steps on a timed clock, with resources,
  // cooldowns, charges, toggles, damage over time and attack timing. simulateFight drives it with a rotation; a fight
  // session (createFightSession) drives it with the player's inputs - one machine, so the numbers cannot differ.
  const makeFight = (opts: { resources: boolean; stopAtKill: boolean; castTime: (slot: AbilitySlot) => number }) => {
    const events: SimOutput['events'] = [];
    const actions: NonNullable<SimOutput['actions']> = [];
    const resourceLog: NonNullable<SimOutput['resourceLog']> = [];
    const tally = new Map<string, { source: SimSource; sourceId?: number; label: string; damage: number; casts: number; hits: number }>();
    const byType = { physical: 0, magic: 0, true: 0 };
    let dealt = 0, timeToKill: number | undefined, firstHit: number | undefined;
    const keyOf = (src: SimSource, id?: number) => (src === 'item' || src === 'rune' ? `${src}:${id}` : src);
    const rowOf = (src: SimSource, id: number | undefined, label: string) => {
      const k = keyOf(src, id);
      let row = tally.get(k);
      if (!row) { row = { source: src, ...(id !== undefined ? { sourceId: id } : {}), label, damage: 0, casts: 0, hits: 0 }; tally.set(k, row); }
      return row;
    };
    const sourceLabel = (p: { source: SimSource; label: string }) => p.source === 'item' || p.source === 'rune' ? p.label.split(':')[0] : p.source === 'A' ? 'Basic attacks' : p.source === 'P' ? (passive?.name ?? 'Passive') : `${p.source} ${kit.abilities[p.source as AbilitySlot].name}`;
    const deal = (t: number, p: StepPart) => {
      if (hp <= 0 && opts.stopAtKill) return;
      const dmg = p.damage;
      hp -= dmg; dealt += dmg; byType[p.damageType] += dmg;
      if (firstHit === undefined) firstHit = t;
      const row = rowOf(p.source, p.sourceId, sourceLabel(p));
      row.damage += dmg; row.hits++;
      events.push({ t, what: p.label, source: p.source, ...(p.sourceId !== undefined ? { sourceId: p.sourceId } : {}), damage: dmg, damageType: p.damageType, ...(p.crit ? { crit: true } : {}), remainingHealth: Math.max(0, hp),
        ...(p.procId ? { procId: p.procId } : {}), ...(p.kind ? { kind: p.kind } : {}) });
      if (hp <= 0 && timeToKill === undefined) timeToKill = t;
    };
    // resources (start full, regenerate per second)
    const useRes = opts.resources;
    const energy = kit.resourcePool;
    let mana = d.mana, en = energy?.max ?? 0, health = d.health;
    const regen = (dt: number) => {
      if (!(dt > 0)) return;
      mana = Math.min(d.mana, mana + d.manaRegenPerSecond * dt);
      if (energy) en = Math.min(energy.max, en + energy.regenPerSecond * dt);
      health = Math.min(d.health, health + d.healthRegenPerSecond * dt);
    };
    const abilityInfo = (slot: AbilitySlot) => abilities.find((x) => x.slot === slot)!;
    const costOf = (slot: AbilitySlot) => {
      const a = kit.abilities[slot], info = abilityInfo(slot);
      const amount = info.cost && !info.cost.perSecond ? info.cost.amount : 0;
      const pool: 'mana' | 'energy' | 'none' = a.costType === 'mana' ? 'mana' : (a.costType === 'energy' || a.costType === 'other') && energy ? 'energy' : 'none';
      return { amount, pool, health: info.cost?.healthCost ?? 0, perSecond: info.cost?.perSecond ? info.cost.amount : 0 };
    };
    const affordable = (slot: AbilitySlot) => {
      if (!useRes) return true;
      const c = costOf(slot);
      if (c.pool === 'mana' && mana + 1e-9 < c.amount) return false;
      if (c.pool === 'energy' && en + 1e-9 < c.amount) return false;
      if (c.health > 0 && health - c.health < 1) return false;
      return true;
    };
    const pay = (slot: AbilitySlot) => {
      if (!useRes) return;
      const c = costOf(slot);
      if (c.pool === 'mana') mana -= c.amount; else if (c.pool === 'energy') en -= c.amount;
      health -= c.health;
    };
    // abilities: cooldowns after haste, charges, cast times
    const cdReady: Record<AbilitySlot, number> = { Q: 0, W: 0, E: 0, R: 0 };
    const charges: Partial<Record<AbilitySlot, { n: number; max: number; recharge: number; next?: number }>> = {};
    for (const sl of slots) {
      const a = kit.abilities[sl], rk = input.ranks[sl];
      if (rk > 0 && a.charges) {
        const haste = a.cooldownIgnoresHaste ? 0 : d.abilityHaste + (sl === 'R' ? d.ultimateHaste : d.basicAbilityHaste);
        charges[sl] = { n: a.charges.max, max: a.charges.max, recharge: at(a.charges.recharge, rk - 1) * 100 / (100 + Math.max(-50, haste)) };
      }
    }
    const rechargeTo = (t: number) => {
      for (const sl of slots) {
        const c = charges[sl];
        if (!c) continue;
        while (c.next !== undefined && c.next <= t + 1e-9) { c.n++; c.next = c.n < c.max ? c.next + c.recharge : undefined; }
      }
    };
    const readyAt = (sl: AbilitySlot) => { const c = charges[sl]; const cd = cdReady[sl]; return c && c.n <= 0 ? Math.max(cd, c.next ?? Infinity) : cd; };
    const castable = (sl: AbilitySlot) => input.ranks[sl] > 0 && abilityInfo(sl).cooldown !== undefined;
    const isReady = (sl: AbilitySlot, t: number) => castable(sl) && readyAt(sl) <= t + 1e-9 && affordable(sl);
    // damage over time and toggles tick on the clock (every SIM_TICK s)
    const dotsActive: (StepDot & { start: number; next: number; left: number })[] = [];
    const schedule = (t: number, ds: StepDot[]) => { for (const x of ds) if (x.duration > 0 && x.perSecond > 0) dotsActive.push({ ...x, start: t, next: t + SIM_TICK, left: x.duration }); };
    const toggles: { slot: AbilitySlot; rate: number; type: 'physical' | 'magic' | 'true'; cost: number; next: number }[] = [];
    const tickTo = (t: number) => {
      for (;;) {
        let best: { at: number; run: () => void } | undefined;
        for (const x of dotsActive) if (x.left > 1e-9 && x.next <= t + 1e-9 && (!best || x.next < best.at)) best = { at: x.next, run: () => {
          const dt = Math.min(SIM_TICK, x.left);
          x.left -= dt;
          deal(x.next, { source: x.source, ...(x.sourceId !== undefined ? { sourceId: x.sourceId } : {}), label: `${x.label} (over time)`, damage: x.perSecond * dt, damageType: x.damageType, kind: 'dot', ...(x.procId ? { procId: x.procId } : {}) });
          x.next += SIM_TICK;
        } };
        for (const g of toggles) if (g.next <= t + 1e-9 && (!best || g.next < best.at)) best = { at: g.next, run: () => {
          const tt = g.next;
          if (useRes && g.cost > 0) {
            const c = costOf(g.slot);
            if (c.pool === 'mana') { if (mana < g.cost * SIM_TICK) { g.next = Infinity; return; } mana -= g.cost * SIM_TICK; }
            else if (c.pool === 'energy') { if (en < g.cost * SIM_TICK) { g.next = Infinity; return; } en -= g.cost * SIM_TICK; }
          }
          deal(tt, { source: g.slot, label: `${g.slot} ${kit.abilities[g.slot].name} (toggle)`, damage: g.rate * SIM_TICK, damageType: g.type, kind: 'dot', procId: `toggle:${g.slot}` });
          g.next += SIM_TICK;
        } };
        if (!best) break;
        best.run();
        if (hp <= 0 && opts.stopAtKill) break;
      }
      for (let i = dotsActive.length - 1; i >= 0; i--) if (dotsActive[i].left <= 1e-9) dotsActive.splice(i, 1);
    };
    const empoweredQueue: { slot: AbilitySlot; left: number }[] = [];
    let nextAttack = 0, lastT = 0, busyUntil = 0;
    const attackPeriod = () => 1 / Math.max(0.1, d.attackSpeed);
    const logRes = (t: number) => { if (useRes && (d.mana > 0 || energy || kit.abilities.Q.healthCost || kit.abilities.W.healthCost || kit.abilities.E.healthCost || kit.abilities.R.healthCost)) resourceLog.push({ t: Math.round(t * 1000) / 1000, ...(d.mana > 0 && kit.usesMana ? { mana } : {}), ...(energy ? { energy: en } : {}), health }); };
    const dead = () => hp <= 0 && opts.stopAtKill;
    /** bring the clock to t: regeneration, recharges, damage-over-time and toggle ticks up to and including t */
    const advanceTo = (t: number) => {
      if (t < lastT) t = lastT;
      regen(t - lastT); lastT = t;
      rechargeTo(t);
      tickTo(t);
      clock = t;
    };
    const attackReadyAt = () => Math.max(nextAttack, busyUntil);
    /** a basic attack at t (the caller has checked attackReadyAt() <= t); empowered abilities ride on it */
    const attack = (t: number) => {
      clock = t;
      const emp = empoweredQueue.filter((x) => x.left > 0).map((x) => x.slot);
      const stp = doStep('A', true, emp);
      for (const x of empoweredQueue) x.left--;
      for (let i = empoweredQueue.length - 1; i >= 0; i--) if (empoweredQueue[i].left <= 0) empoweredQueue.splice(i, 1);
      for (const p of stp.parts) deal(t, p);
      schedule(t, stp.dots);
      rowOf('A', undefined, 'Basic attacks').casts++;
      actions.push({ t, action: 'A' });
      nextAttack = t + attackPeriod();
    };
    /** a cast at t (the caller has checked isReady); returns its cast time and whether it dealt damage */
    const cast = (sl: AbilitySlot, t: number): { castTime: number; damaging: boolean } => {
      clock = t;
      const a = kit.abilities[sl];
      pay(sl);
      const info = abilityInfo(sl);
      const c = charges[sl];
      if (c) { c.n--; if (c.next === undefined) c.next = t + c.recharge; }
      rowOf(sl, undefined, `${sl} ${a.name}`).casts++;
      actions.push({ t, action: sl });
      if (a.attackModifier) {
        // empowers the next attack: the parts are delivered once, by the next attack (an attack reset)
        empoweredQueue.push({ slot: sl, left: 1 });
        cdReady[sl] = t + (c ? 0 : info.cooldown ?? 0);
        nextAttack = Math.min(nextAttack, t);
        return { castTime: 0, damaging: info.totalAfterMitigation > 0 };
      }
      const before = events.length;
      const stp = doStep(sl, true);
      for (const p of stp.parts) deal(t, p);
      schedule(t, stp.dots);
      const ct = opts.castTime(sl);
      const longest = a.cooldownStartsOnEnd ? Math.max(0, ...stp.dots.map((x) => x.duration)) : 0;
      // the cooldown starts when the cast starts (or, cooldownStartsOnEnd, when its effect ends); with charges the next
      // charge can be used once this cast is over (the kit's cooldown is the time between two casts when it is shorter
      // than the recharge - Caitlyn's 0.5 s - and is ignored when it only repeats the recharge - Gangplank's kegs)
      cdReady[sl] = c ? t + Math.max(ct, (info.cooldown ?? 0) < c.recharge - 1e-9 ? info.cooldown ?? 0 : 0) : t + longest + (info.cooldown ?? 0);
      busyUntil = t + ct;
      nextAttack = Math.max(nextAttack, busyUntil);
      return { castTime: ct, damaging: events.length > before || stp.dots.length > 0 };
    };
    /** switch a toggle on (true) or off; returns whether it has damage per second */
    const toggle = (sl: AbilitySlot, t: number, on: boolean): boolean => {
      clock = t;
      const i = toggles.findIndex((g) => g.slot === sl);
      if (!on) { if (i >= 0) { toggles.splice(i, 1); actions.push({ t, action: sl }); } return true; }
      if (i >= 0) return true;
      const a = kit.abilities[sl];
      const ab = abilityAt(sl, hp);
      const rate = toggleRate(ab.lines, ab.parts);
      const type = ab.lines.find((l) => l.perSecond && l.totalOverDuration === undefined && l.kind === 'damage')?.damageType ?? 'magic';
      toggles.push({ slot: sl, rate, type, cost: costOf(sl).perSecond, next: t + SIM_TICK });
      rowOf(sl, undefined, `${sl} ${a.name}`).casts++;
      actions.push({ t, action: sl });
      pay(sl);
      return rate > 0;
    };
    // ---- item actives (SPEC-dummy-runes-items-smite.md §1): playable in a session, never used by simulateFight
    const inventory = items.filter((it) => !it.rune);
    const activeReady = new Map<string, number>();
    const activeOf = (slot: number) => {
      const it = inventory[slot - 1];
      if (!it || it.notOwnable) return undefined;
      const ac = it.actives?.[0];
      if (!ac) return undefined;
      const dmgProcs = procs.filter((pr) => pr.itemId === it.itemId && !pr.rune && pr.ref === ac.ref && pr.passiveKind === 'active' && pr.ef.trigger.kind !== 'perSecond');
      const cdFromModel = dmgProcs.map((pr) => ('cooldown' in pr.ef.trigger && pr.ef.trigger.cooldown !== undefined ? cdOf(pr, pr.ef.trigger.cooldown) : 0)).find((x) => x > 0);
      return { it, ac, dmgProcs, cooldown: ac.cooldown ?? cdFromModel ?? 0, key: `${it.itemId}|${ac.ref}` };
    };
    /** fire the active of inventory slot 1-6 at t (the caller has checked readiness); damaging effects through the item's lines */
    const useActive = (slot: number, t: number): { damaging: boolean } => {
      const a = activeOf(slot)!;
      clock = t;
      activeReady.set(a.key, t + a.cooldown);
      rowOf('item', a.it.itemId, a.it.name).casts++;
      actions.push({ t, action: `I${slot}` as 'A' });
      let damaging = false;
      for (const pr of a.dmgProcs) {
        if (!holderOk(pr.ef) || !windowOk(pr, hp)) continue;
        const l = procLine(pr, hp);
        if (!(l.afterMitigation > 0)) continue;
        damaging = true;
        const procId = `item:${pr.itemId}:${pr.ef.id}`;
        if (pr.ef.duration && pr.ef.duration > 0) schedule(t, [{ source: 'item', sourceId: pr.itemId, label: `${pr.name}: ${l.label}`, perSecond: l.afterMitigation / pr.ef.duration, duration: pr.ef.duration, damageType: l.damageType ?? 'magic', procId }]);
        else deal(t, { source: 'item', sourceId: pr.itemId, label: `${pr.name}: ${l.label}`, damage: l.afterMitigation, damageType: l.damageType ?? 'magic', procId, kind: 'active' });
      }
      return { damaging };
    };
    const procCd = (pr: Proc) => ('cooldown' in pr.ef.trigger && pr.ef.trigger.cooldown !== undefined ? cdOf(pr, pr.ef.trigger.cooldown) : 0);
    /** the attack after a cast would carry a ready spellblade (Sheen, Lich Bane, Trinity Force …) */
    const spellbladeReady = (t: number) => lastWasAbility && procs.some((pr) => pr.ef.trigger.kind === 'spellblade' && pr.passiveKind !== 'active' && (nextReady.get(pr) ?? 0) <= t + 1e-9);
    /** the live state of every rune of the page (SPEC-dummy-runes-items-smite.md §1) */
    const runeStates = (t: number) => {
      const runeItems = items.filter((it) => it.rune);
      return runeItems.map((it, j) => {
        const effects = it.model?.passives.flatMap((p) => p.effects) ?? [];
        const mine = procs.filter((pr) => pr.rune && pr.itemId === it.itemId && pr.ref === it.model?.passives[0]?.ref);
        let state: 'idle' | 'charging' | 'ready' | 'cooldown' | 'active' = 'idle';
        let stacks: { current: number; max: number } | undefined, cooldown: { total: number; remaining: number } | undefined;
        let window: { remaining: number } | undefined, chargeUp: { remaining: number } | undefined;
        // stacking stats (Conqueror, Lethal Tempo): the stacks reached
        // (the stacks reached by the hits so far: what the next hit will be read at)
        ramps.forEach((rp) => { if (rp.entry === j) {
          const rate = rp.perAttack !== undefined || rp.perAbility !== undefined ? { attack: rp.perAttack ?? 0, ability: rp.perAbility ?? 0 } : { attack: 1 / Math.max(1e-9, rp.hitsPerStack), ability: rp.hits === 'attacks' ? 0 : 1 / Math.max(1e-9, rp.hitsPerStack) };
          const cur = Math.min(rp.stacks, attackHits * rate.attack + (rp.hits === 'physicalHits' ? physicalCastHits : rp.hits === 'attacks' ? 0 : castHits) * rate.ability);
          stacks = { current: Math.round(cur * 100) / 100, max: rp.stacks }; if (cur > 1e-9) state = 'active';
        } });
        for (const pr of mine) {
          const tr = pr.ef.trigger;
          const cd = procCd(pr);
          const ready = nextReady.get(pr);
          if (ready !== undefined && ready > t + 1e-9 && cd > 0 && tr.kind !== 'firstAttacksAfterCooldown') { cooldown = { total: cd, remaining: ready - t }; state = 'cooldown'; }
          if (tr.kind === 'afterHits') {
            if (tr.chargeUp && ready === undefined && t < tr.chargeUp - 1e-9) { chargeUp = { remaining: tr.chargeUp - t }; if (state === 'idle') state = 'charging'; }
            if (tr.hits > 1 && !stacks) {
              const b = sinceProc.get(pr) ?? { a: 0, c: 0, pc: 0 };
              const n = Math.min(tr.hits, hitsFor(tr.from, attackHits - b.a, castHits - b.c, physicalCastHits - b.pc));
              stacks = { current: state === 'cooldown' ? 0 : n, max: tr.hits };
              if (state === 'idle' && n > 0) state = 'charging';
            }
            if (state === 'idle' && (afterPending.has(pr) || (tr.hits <= 1 && !chargeUp))) state = 'ready';
          } else if (tr.kind === 'firstAttacksAfterCooldown') {
            const start = sinceProc.get(pr)?.a;
            const left = ready !== undefined && start !== undefined && ready > t + 1e-9 ? Math.max(0, tr.attacks - (attackHits - start)) : 0;
            if (left > 0) { window = { remaining: left }; state = 'active'; }
            else if (ready !== undefined && ready > t + 1e-9) { cooldown = { total: procCd(pr) || cdOf(pr, tr.cooldown), remaining: ready - t }; state = 'cooldown'; }
            else state = 'ready';
          } else if (tr.kind === 'atFullStacks') {
            if (stacks && stacks.current >= stacks.max - 1e-9) state = 'active';
          } else if (state === 'idle' && cd > 0) state = 'ready';
          // a count earned over the game (Dark Harvest souls): the tunable behind the amount's scale
          const sc = typeof pr.ef.amount === 'object' && pr.ef.amount !== null && 'scale' in pr.ef.amount ? pr.ef.amount.scale : undefined;
          if (!stacks && sc && typeof sc === 'object' && '$t' in sc) {
            const tdef = pr.model?.tunables?.[sc.$t];
            if (tdef) stacks = { current: resolveNum(sc, 0, kit, pr.model?.tunables, pr.tun, input.S), max: tdef.max };
          }
        }
        // amplifier windows (First Strike, Press the Attack's exposure)
        for (const amp of amps) if (amp.source === it.name && comboActive?.has(amp.key)) {
          const until = activeUntil.get(amp.key) ?? Infinity;
          if (until + 1e-9 >= t) { if (Number.isFinite(until)) window = { remaining: until - t }; state = 'active'; }
        }
        // stacks held over the game (Legend runes): the stat effect's average stacks
        if (!stacks) for (const ef of effects) if (ef.type === 'stat' && ef.stacks && !ef.stacks.ramp && ef.stacks.max !== undefined) {
          stacks = { current: resolveNum(ef.stacks.average, 0, kit, it.model?.tunables, it.tun, input.S), max: ef.stacks.max };
        }
        return { id: it.itemId, name: it.name, icon: it.icon ?? `${it.itemId}.png`, keystone: !!it.keystone, state,
          ...(stacks ? { stacks } : {}), ...(cooldown ? { cooldown } : {}), ...(window ? { window } : {}), ...(chargeUp ? { chargeUp } : {}) };
      });
    };
    /** the live state of the inventory: actives and passive procs (SPEC-dummy-runes-items-smite.md §1) */
    const itemStates = (t: number) => inventory.map((it, i) => {
      const a = activeOf(i + 1);
      const active = a ? { name: a.ac.name, cooldown: a.cooldown, readyIn: Math.max(0, (activeReady.get(a.key) ?? 0) - t), damaging: a.dmgProcs.length > 0 } : undefined;
      let passive: { state: 'idle' | 'ready' | 'cooldown'; stacks?: { current: number; max: number }; cooldown?: { total: number; remaining: number }; label?: string } | undefined;
      for (const pr of procs.filter((x) => !x.rune && x.itemId === it.itemId && x.passiveKind !== 'active')) {
        const tr = pr.ef.trigger;
        const cd = procCd(pr);
        const ready = nextReady.get(pr) ?? 0;
        const onCd = cd > 0 && ready > t + 1e-9 ? { total: cd, remaining: ready - t } : undefined;
        if (tr.kind === 'spellblade') { passive = { state: onCd ? 'cooldown' : lastWasAbility ? 'ready' : 'idle', ...(onCd ? { cooldown: onCd } : {}), label: pr.ef.label }; break; }
        if (tr.kind === 'onHit' && tr.everyN !== undefined) { const cur = autos % tr.everyN; passive = { state: cur === tr.everyN - 1 ? 'ready' : 'idle', stacks: { current: cur, max: tr.everyN }, label: pr.ef.label }; break; }
        if (tr.kind === 'energized') { passive = { state: used.has(pr) ? 'idle' : 'ready', label: pr.ef.label }; break; }
        if (onCd) { passive = { state: 'cooldown', cooldown: onCd, label: pr.ef.label }; break; }
        if (!passive && cd > 0) passive = { state: 'ready', label: pr.ef.label };
      }
      return { slot: i + 1, id: it.itemId, name: it.name, icon: it.icon ?? `${it.itemId}.png`, ...(active ? { active } : {}), ...(passive ? { passive } : {}) };
    });

    return {
      activeOf, useActive, activeReady, spellbladeReady, runeStates, itemStates,
      events, actions, resourceLog, tally, byType, toggles, dotsActive, empoweredQueue, charges, cdReady,
      get dealt() { return dealt; }, get timeToKill() { return timeToKill; }, get firstHit() { return firstHit; },
      get hp() { return hp; }, get maxMana() { return d.mana; }, get usesMana() { return kit.usesMana && d.mana > 0; },
      /** what is running at t: stacking rune stats, amplifier windows, damage over time, toggles (SPEC-dummy-play.md activeEffects) */
      effects: (t: number) => {
        const out: { label: string; remaining?: number; stacks?: number }[] = [];
        ramps.forEach((rp, i) => { const st = Math.max(0, rampStacks[i]); if (st > 0) out.push({ label: rp.name, stacks: Math.round(st * 100) / 100 }); });
        for (const amp of amps) if (comboActive?.has(amp.key)) { const until = activeUntil.get(amp.key) ?? Infinity; if (until + 1e-9 >= t) out.push({ label: amp.source, ...(Number.isFinite(until) ? { remaining: Math.max(0, until - t) } : {}) }); }
        for (const x of dotsActive) if (x.left > 1e-9) out.push({ label: x.label, remaining: x.left });
        for (const g of toggles) if (Number.isFinite(g.next)) out.push({ label: `${g.slot} ${kit.abilities[g.slot].name} (on)` });
        return out;
      },
      get lastT() { return lastT; }, get busyUntil() { return busyUntil; }, get nextAttack() { return nextAttack; }, get resources() { return { mana, energy: en, health }; },
      dead, advanceTo, attackReadyAt, attack, cast, toggle, readyAt, isReady, castable, affordable, costOf, abilityInfo, attackPeriod, logRes,
      nextEventAfter: (now: number, T: number) => {
        let next = Math.min(T, nextAttack > now ? nextAttack : Infinity);
        for (const sl of slots) { if (input.ranks[sl] <= 0 || kit.abilities[sl].isToggle) continue; const r = readyAt(sl); if (r > now + 1e-9) next = Math.min(next, r); }
        for (const x of dotsActive) if (x.left > 1e-9) next = Math.min(next, x.next);
        for (const g of toggles) next = Math.min(next, g.next);
        return next;
      },
    };
  };

  // ---- fight simulation (SPEC-dps.md §1): the machine driven by a rotation
  let simulation: SimOutput | undefined;
  if (input.sim) {
    const spec = input.sim;
    const T = spec.duration;
    const m = makeFight({ resources: spec.resources, stopAtKill: spec.stopAtKill, castTime: spec.castTime });
    const order2 = spec.order;
    // toggles in the rotation: switched on at the start for the whole fight (when they deal damage)
    for (const sl of order2.filter((x): x is AbilitySlot => x !== 'A')) {
      const a = kit.abilities[sl];
      if (!a.isToggle || input.ranks[sl] <= 0) continue;
      const ab = abilityAt(sl, hp);
      if (!(toggleRate(ab.lines, ab.parts) > 0)) continue;
      m.toggle(sl, 0, true);
    }
    m.logRes(0);
    let now = 0, guard = 0, lastWasCast = false;
    while (now < T - 1e-9 && guard++ < 20000) {
      m.advanceTo(now);
      if (m.dead()) break;
      // weaving (auto rotation): right after a cast, attack first when the attack is ready and it carries something -
      // a charged spellblade (Sheen, Lich Bane, Trinity Force …) or an ability that empowers the next attack
      if (spec.weave && (m.empoweredQueue.length > 0 || (lastWasCast && m.spellbladeReady(now)))) {
        const ra = m.attackReadyAt();
        if (ra <= now + 1e-9) { m.attack(now); lastWasCast = false; m.logRes(now); continue; }
        // hold the next cast for an attack that is about to be ready (SIM_WEAVE_WAIT), as a player weaves
        if (ra - now <= SIM_WEAVE_WAIT + 1e-9 && ra < T - 1e-9) { now = ra; continue; }
      }
      // the first ready action in the priority order
      let acted = false;
      for (const tok of order2) {
        if (tok === 'A') {
          if (m.attackReadyAt() <= now + 1e-9) { m.attack(now); acted = true; lastWasCast = false; break; }
          continue;                                         // the attack is not ready: abilities after 'A' may be cast
        }
        const sl = tok as AbilitySlot;
        if (!spec.useUltimate && sl === 'R') continue;
        if (!m.isReady(sl, now) || kit.abilities[sl].isToggle) continue;
        if (!spec.wantsCast(sl, hp, () => abilityAt(sl, hp).total, T - now)) continue;
        const r = m.cast(sl, now);
        now += r.castTime;
        acted = true; lastWasCast = true;
        break;
      }
      if (acted) { m.logRes(now); continue; }
      // nothing to do: wait for the next attack, cooldown, charge, tick or resource
      let next = m.nextEventAfter(now, T);
      if (!(next > now + 1e-9)) next = now + SIM_TICK;      // waiting for resources
      now = Math.min(T, next);
    }
    if (!m.dead()) m.advanceTo(T);
    clock = 0;
    simulation = { events: m.events, actions: m.actions, tally: [...m.tally.values()], byType: m.byType, dealt: m.dealt, ...(m.timeToKill !== undefined ? { timeToKill: m.timeToKill } : {}), ...(m.resourceLog.length ? { resourceLog: m.resourceLog } : {}), hp };
  }

  // ---- fight session (SPEC-dummy-play.md §1): the machine driven by the player's inputs
  let session: FightMachine | undefined;
  if (input.session) {
    const spec = input.session;
    const m = makeFight({ resources: spec.resources, stopAtKill: true, castTime: spec.castTime });
    const on = new Set<AbilitySlot>();
    const ramps2 = input.comboRamps ?? [];
    session = {
      act: (action, t) => {
        const before = m.events.length;
        m.advanceTo(t);
        const now = m.lastT;
        const out = (accepted: boolean, reason?: SessionReason, readyIn?: number) =>
          ({ accepted, ...(reason ? { reason } : {}), ...(readyIn !== undefined ? { readyIn: Math.max(0, readyIn) } : {}), events: m.events.slice(before) });
        if (m.dead()) return out(false, 'dead');
        if (/^I[1-6]$/.test(action)) {
          // an item active: instant (no cast time, does not touch the attack timer); not-learned = no active in that slot
          const slot = Number(action.slice(1));
          const a = m.activeOf(slot);
          if (!a) return out(false, 'not-learned');
          const r = m.activeReady.get(a.key) ?? 0;
          if (r > now + 1e-9) return out(false, 'cooldown', r - now);
          const res = m.useActive(slot, now);
          return out(true, res.damaging ? undefined : 'no-damage');
        }
        if (action === 'A') {
          const ra = m.attackReadyAt();
          if (ra > now + 1e-9) return out(false, 'attack-not-ready', ra - now);
          m.attack(now);
          return out(true);
        }
        const sl = action as AbilitySlot;
        if (!m.castable(sl)) return out(false, 'not-learned');
        const a = kit.abilities[sl];
        if (a.isToggle) {
          // a toggle: each press switches it (switching on pays the cast cost; it then costs per second while on)
          if (on.has(sl)) { on.delete(sl); m.toggle(sl, now, false); cdReady0(sl, now); return out(true); }
          const r = m.readyAt(sl);
          if (r > now + 1e-9) return out(false, 'cooldown', r - now);
          if (!m.affordable(sl)) return out(false, 'resource');
          on.add(sl);
          const dmg = m.toggle(sl, now, true);
          return out(true, dmg ? undefined : 'no-damage');
        }
        // one cast at a time: during another cast's cast time an ability is not ready yet
        const r = Math.max(m.readyAt(sl), m.busyUntil);
        if (r > now + 1e-9) return out(false, 'cooldown', r - now);
        if (!m.affordable(sl)) return out(false, 'resource');
        const res = m.cast(sl, now);
        return out(true, res.damaging ? undefined : 'no-damage');
      },
      advance: (t) => { const before = m.events.length; m.advanceTo(t); return m.events.slice(before); },
      machine: m, ramps: ramps2, toggledOn: on,
    };
    // a toggle's cooldown is the wait before it can be switched on again; it starts when it is switched off
    function cdReady0(sl: AbilitySlot, t: number) { m.cdReady[sl] = t + (m.abilityInfo(sl).cooldown ?? 0); }
  }
  if (immobilizeAssumed && procs.some((pr) => pr.ef.trigger.kind === 'onImmobilize')) warnings.push(`The kit data does not say which of ${kit.name}'s abilities immobilise: the ${input.sim ? 'simulation' : 'combo'} takes the first ability cast as the immobilising one.`);
  if (!input.session) comboActive = null;          // a session keeps the amplifier windows live

  return {
    championId: kit.id, level: input.level, ranks: { ...input.ranks },
    stats: {},                                     // filled by the engine (it owns the sheet)
    mitigation: staticMitigation,
    autoAttack: { raw: auto0.raw, afterMitigation: auto0.afterMitigation, critChance: staticCrit, onHit: auto0.onHit, total: auto0.total },
    abilities, itemProcs, runeProcs,
    combo: { sequence: tokens, steps, total, percentOfCurrentHealth: hp0 > 0 ? total / hp0 * 100 : 0, kills, overkill },
    warnings,
    ...(simulation ? { simulation } : {}),
    ...(session ? { session } : {}),
  };
}

/** The kits' `blend` wording for a part stored net of the basic attack it empowers (packages/kits REVIEW.md §17.3). */
const NET_OF_EMPOWERED_ATTACK = /net of the basic attack it empowers/i;

/** Items whose once-per-fight proc rides on the first basic attack of the combo. */
const ONCE_ON_FIRST_AUTO: ReadonlySet<string> = new Set(['Heartsteel', "Dead Man's Plate", "Scout's Slingshot", 'Scorchclaw Pup']);

function triggerWords(t: Extract<Effect, { type: 'damage' }>['trigger'], kind: 'passive' | 'active', cd: (n: Num | undefined) => number): string {
  // cooldowns read at the holder's level (a per-level curve prints one number) and through tunables
  const sec = (n: Num | undefined) => fmt(cd(n));
  const base = (() => {
    switch (t.kind) {
      case 'onHit': return t.everyN ? `every ${t.everyN}${t.everyN === 2 ? 'nd' : t.everyN === 3 ? 'rd' : 'th'} basic attack` : 'on every basic attack';
      case 'spellblade': return `on the next basic attack after an ability (${sec(t.cooldown)} s cooldown)`;
      case 'energized': return 'Energized attack (fully charged)';
      case 'onAbilityHit': return `on ability hit${t.cooldown !== undefined ? ` (${sec(t.cooldown)} s cooldown)` : ''}${t.perTarget ? ', per target' : ''}`;
      case 'onUltimate': return `when the ultimate hits${t.cooldown !== undefined ? ` (${sec(t.cooldown)} s cooldown)` : ''}`;
      case 'onImmobilize': return `when you immobilise a champion${t.cooldown !== undefined ? ` (${sec(t.cooldown)} s cooldown)` : ''}`;
      case 'periodic': return `${sec(t.cooldown)} s cooldown`;
      case 'perSecond': return 'per second';
      case 'oncePerFight': return 'once per fight (or a modelled number of times)';
      case 'onTakeDamage': return 'when taking damage';
      case 'afterHits': return `on the ${ordinal(t.hits)} separate ${t.from === 'attacks' ? 'basic attack' : 'attack or ability'} on a champion${t.cooldown !== undefined ? ` (${sec(t.cooldown)} s cooldown${t.chargeUp ? `, first after ${fmt(t.chargeUp)} s in combat` : ''})` : ''}`;
      case 'firstAttacksAfterCooldown': return `the first ${t.attacks} basic attacks after a ${sec(t.cooldown)} s cooldown`;
      case 'atFullStacks': return `every ${t.on === 'attacks' ? 'basic attack' : 'attack or ability'} at full stacks (${t.ramp.stacks})`;
      default: return t.kind;
    }
  })();
  return kind === 'active' ? `active: ${base}` : base;
}

/** Default combo: every damaging ability once in the skill order with R last, one basic attack after each ability. */
function comboOrder(ranks: Record<AbilitySlot, number>, skillOrder: AbilitySlot[] | undefined, abilities: AbilityDamage[]): ComboToken[] {
  const out: ComboToken[] = [];
  const basics = (skillOrder ?? ['Q', 'W', 'E']).filter((s): s is 'Q' | 'W' | 'E' => s !== 'R' && ranks[s] > 0);
  for (const s of [...basics, 'R' as const]) {
    const ab = abilities.find((x) => x.slot === s);
    if (!ab || ab.rank <= 0 || !(ab.totalAfterMitigation > 0)) continue;
    out.push(s, 'A');
  }
  if (!out.length) out.push('A');
  return out;
}

function ordinal(n: number): string {
  const k = Math.round(n);
  return k === 1 ? 'first' : k === 2 ? 'second' : k === 3 ? 'third' : `${k}th`;
}

export type { Num };
