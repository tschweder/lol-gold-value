// SPEC §7 - passive encoding schema. Re-exported by packages/models/src/types.ts.
// Additions to the frozen contract are marked "ADDITIVE" and are all optional fields.

import type { StatKey } from './stat-keys.ts';
import type { RatioStat } from './kit-types.ts';

/** A literal, or a reference to a tunable of this item. ADDITIVE (rune round 2): or 18 values by the holder's level
 *  (index 0 = level 1), wherever a Num is accepted (trigger cooldowns, caps, uptimes, amounts). */
export type BasicNum = number | { $t: string } | number[];
/** ADDITIVE: every `Num` may also be split by the holder's attack type: `{ melee: 30, ranged: 10 }`. */
export type Num = BasicNum | { melee: BasicNum; ranged: BasicNum };

export interface Tunable { label: string; default: number; min: number; max: number; step: number; unit?: string; help?: string;
  /** ADDITIVE (rune round 2): the default by game stage (the preset's stage: early / mid / late / full; other scenarios
   *  by the nearest preset level). `default` stays the plain number (the value a UI shows) and is used when the stage is
   *  unknown; a value set by the user always wins. Souls, Legend stacks, bounty stacks, Grasp health, Gathering Storm. */
  byStage?: { early: number; mid: number; late: number; full: number } }

/** The game stage a scenario stands for (Tunable.byStage). */
export type Stage = 'early' | 'mid' | 'late' | 'full';

export interface Amount {
  base?: number | number[];                         // flat, or 18 values by holder level
  ranged?: number | number[];                       // replaces `base` for ranged holders
  ratios?: { stat: RatioStat; coeff: number; rangedCoeff?: number }[];
  cap?: Num;                                        // e.g. vs monsters caps are ignored; champion caps kept (ADDITIVE: any Num, e.g. a level curve)
  /** ADDITIVE: the whole amount (after ratios and cap) is multiplied by this - lets an amount depend on a tunable. */
  scale?: Num;
}

export type Trigger =
  | { kind: 'always' }
  | { kind: 'onHit'; everyN?: number }
  | { kind: 'onAbilityHit'; cooldown?: Num; perTarget?: boolean;
      /** ADDITIVE: count damaging casts, not hit events (a damage-over-time ability then counts once, not once per second). */
      perCast?: boolean }
  | { kind: 'spellblade'; cooldown: Num }
  | { kind: 'energized'; extraStacksPerAttack?: number /* ADDITIVE: e.g. Statikk Shiv's Electroshock */ }
  | { kind: 'onUltimate';
      /** ADDITIVE: only ultimates that damage an enemy trigger it (Malignance). Default: any ultimate cast. */
      requiresDamage?: boolean;
      /** ADDITIVE: the effect's own cooldown in seconds (limits short-cooldown ultimates and form swaps). */
      cooldown?: Num }
  | { kind: 'onImmobilize'; cooldown?: Num }
  | { kind: 'onTakeDamage'; cooldown?: Num }
  | { kind: 'periodic'; cooldown: Num }             // item cooldown or active; affected by nothing unless noted
  | { kind: 'perSecond'; uptime: Num }              // auras, burns while in combat
  | { kind: 'oncePerFight'; times?: Num /* ADDITIVE: N times per fight (e.g. takedowns), default 1 */ }
  /** ADDITIVE: an emergency effect that triggers when the holder drops low (Lifeline). Count per fight =
   *  chance × fightInterval ÷ (fightInterval + chance × cooldown), where `chance` is the share of fights in which the holder gets that low (the renewal form of every cooldown). */
  | { kind: 'lifeline'; cooldown: Num; chance: Num }
  /** ADDITIVE (runes): fires on the `hits`-th separate hit on a champion - basic attacks only, or attacks and damaging
   *  ability casts (Electrocute: 3 attacks or abilities; Press the Attack: 3 attacks; Grasp / Aery: 1). Per fight:
   *  qualifying hits ÷ `hits`, limited by the cooldown like every cooldown (cooldownCount). The damage calculator's
   *  combo fires it on the step that lands the `hits`-th hit (once per combo when it has a cooldown). */
  | { kind: 'afterHits'; hits: number; from: 'attacks' | 'attacksOrAbilities'; cooldown?: Num;
      /** ADDITIVE (rune round 2): seconds in combat before the first proc can happen (Grasp: 4). Fight model: procs at
       *  chargeUp, chargeUp + cooldown, … inside the fight (floor((fight − chargeUp) ÷ cooldown) + 1, none when the fight is
       *  shorter), every fight (the charge starts over); still at most the qualifying hits ÷ hits. Combo: not before the
       *  combo's clock (see the damage calculator) reaches chargeUp. */
      chargeUp?: number }
  /** ADDITIVE (rune round 2): the first `attacks` basic attacks after the cooldown (Hail of Blades: 3 attacks, 10 s).
   *  Per fight: attacks × cooldownCount(cooldown), at most the fight's attacks. Combo: the first `attacks` attacks. */
  | { kind: 'firstAttacksAfterCooldown'; attacks: number; cooldown: Num }
  /** ADDITIVE (rune round 2): every hit once a ramp is full (Lethal Tempo's bolt on every attack at full stacks;
   *  Conqueror's heal at full stacks). The ramp is described like `Ramp`; `on` = which hits carry the effect.
   *  Per fight: the qualifying hits after the stacks are full (none while they build). On `heal.percentOfDamageDealt`:
   *  the share of the fight's hits made at full stacks. Combo: every qualifying hit once the stacks are full. */
  | { kind: 'atFullStacks'; ramp: Ramp; on: 'attacks' | 'attacksOrAbilities' };

/**
 * ADDITIVE (fix round 2): stacks that build with the holder's own hits. The effect's amount is the value at full
 * stacks; the engine multiplies it by the average share of full stacks over the fight: with n hits and H stacks
 * (one stack per `hitsPerStack` hits), n ÷ (2H) while n ≤ H, else (n − H ÷ 2) ÷ n. Black Cleaver's Carve, Terminus.
 */
export interface Ramp { stacks: number; hitsPerStack?: number;
  /** ADDITIVE (runes): 'attacksOrAbilities' = basic attacks + damaging ability casts (Conqueror, Lethal Tempo-like stacks) */
  hits: 'attacks' | 'physicalHits' | 'attacksOrAbilities';
  /** ADDITIVE (rune round 2): stacks per source instead of one per `hitsPerStack` hits (ranged Conqueror: 1 per attack,
   *  2 per ability). When either is set, stacks gained = attacks × perAttack + damaging casts × perAbility (missing = 0). */
  perAttack?: number; perAbility?: number }

/** ADDITIVE: champion conditions on an effect. When the champion does not meet them the effect is worth nothing. */
export interface Requires {
  usesMana?: boolean;
  attackType?: 'melee' | 'ranged';
  /** The champion's kit has a heal or shield for an ally. */
  allyHealOrShield?: boolean;
  /** ADDITIVE (rune round 2): the kit immobilises (stun, root, knock-up …), shields itself, dashes or blinks - read from
   *  ChampionKit.hasImmobilize / hasSelfShield / hasDash (packages/kits). Until the kits carry a flag the condition is
   *  taken as met (hasSelfShield falls back to the kit's own shield parts), with a note in the steps. */
  hasImmobilize?: boolean;
  hasSelfShield?: boolean;
  hasDash?: boolean;
}

/** ADDITIVE: hints for the item's reference users R(item) - who realistically buys it (see model.md, "Reference users"). */
export interface ReferenceUsersHint {
  archetypes?: ('marksman' | 'mage' | 'assassin' | 'fighter' | 'tank' | 'enchanter')[];
  /** Data Dragon class tags, any of (e.g. ['Support']). */
  tags?: string[];
  attackType?: 'melee' | 'ranged';
  adaptive?: 'physical' | 'magic';
  usesMana?: boolean;
  allyHealOrShield?: boolean;
  /** ADDITIVE (fix round 2): build styles (ChampionKit.buildStyle), any of; used instead of `archetypes` for champions whose kit has one. */
  buildStyles?: ('crit' | 'onhit' | 'lethality' | 'bruiser' | 'ap-bruiser' | 'mage' | 'tank' | 'enchanter')[];
  /** ADDITIVE (fix round 2): champions that are always reference users of this item (its best-known buyers), by kit id. */
  include?: string[];
  /** ADDITIVE (fix round 2): every eligible champion is a reference user, not only the top quarter (small pools: enchanters). */
  everyone?: boolean;
  /** Why the stat-block ranking alone picks implausible buyers for this item. */
  why?: string;
}

export interface EffectBase {
  id: string;                                       // unique within the item
  label: string;                                    // short, user-facing
  grade: 'A' | 'B' | 'C';
  /** default self; ally / team scale with scenario.alliesAffected; ADDITIVE: 'oneAlly' = exactly one ally, whatever the scenario says. */
  beneficiary?: 'self' | 'ally' | 'team' | 'oneAlly';
  /** ADDITIVE: champion conditions; unmet = worth nothing for that champion. */
  requires?: Requires;
  /** ADDITIVE: unique group of this one effect (same group across items = counted once in a build), e.g. 'Grievous Wounds'. */
  uniqueGroup?: string;
  /** ADDITIVE (rune round 2): the effect only works while the HOLDER's health is below / above this % (Last Stand, Absolute
   *  Focus). Fight model: the share of the fight inside that window, with the holder's health spread evenly around
   *  Scenario.holderAvgHealthPercent (default CONSTANTS.HOLDER_AVG_HEALTH_PERCENT); the effect's value is scaled by it.
   *  Damage calculator: all or nothing at the request's holderHealthPercent (default 100). */
  onlyBelowHolderHealthPercent?: number;
  onlyAboveHolderHealthPercent?: number;
  /** ADDITIVE: this effect is a genuine cost of the item and may have a negative value (Actualizer's doubled mana costs). */
  isCost?: boolean;
  notes?: string;                                   // modelling caveats shown in the UI
  sourceKeys?: string[];                            // value keys in sr-items.json this was read from
}

export type TargetHealthStat = 'targetMaxHealth' | 'targetCurrentHealth' | 'targetMissingHealth';

export type PenetrationKind =
  | 'armorShredPercent' | 'armorShredFlat' | 'mrShredPercent' | 'mrShredFlat'
  | 'armorPenPercent' | 'magicPenPercent' | 'lethality' | 'magicPenFlat';

export type UtilityKind =
  | 'slow' | 'cc' | 'stasis' | 'revive' | 'spellShield' | 'cleanse' | 'antiHeal' | 'antiShield'
  | 'vision' | 'range' | 'mobility' | 'other';

export type EffectBody =
  | { type: 'stat'; stats: Partial<Record<StatKey, Amount | Num>>; uptime: Num;
      /** amount is per stack when `stacks` is set (ADDITIVE: `max` optional for uncapped stacks; `ramp` instead of
       *  `average` when the stacks build with the holder's hits: average = stacks × the ramp share) */
      stacks?: { max?: number; average?: Num; ramp?: Ramp };
      /** ADDITIVE: adaptive force: 1 point = 1 ability power or 0.6 attack damage, whichever the holder has more of. */
      adaptiveForce?: Amount | Num;
      /** ADDITIVE: the buff only exists inside fights (a burst of speed while attacking): its move speed is priced at
       *  COMBAT_MOVE_SPEED_FACTOR of the permanent price. `uptime` is then a share of the fight. */
      combatOnly?: boolean }
  | { type: 'statAmp'; stat: StatKey; percent: Num; scope: 'total' | 'bonus'; uptime?: Num /* ADDITIVE */ }
  | { type: 'damage';
      /** ADDITIVE (runes): 'adaptive' = physical when the holder has more bonus attack damage than ability power, magic
       *  when it has more ability power, the champion's adaptive type on a tie (Electrocute, Press the Attack, Dark Harvest). */
      damageType: 'physical' | 'magic' | 'true' | 'adaptive'; amount: Amount; trigger: Trigger;
      aoe?: boolean; duration?: number /* DoT: amount is the total over duration */; canCrit?: boolean;
      /** ADDITIVE: hits only enemies other than the primary target: × (scenario.targetsHit − 1), at most `maxTargets` (Cleave, Runaan's). */
      secondaryTargetsOnly?: boolean; maxTargets?: number;
      targetHealth?: { stat: TargetHealthStat; coeff: number; rangedCoeff?: number };
      /** ADDITIVE: the whole proc is increased by up to this fraction, linearly with the target's missing health (Kraken Slayer: 0.75). */
      missingHealthAmp?: Num;
      /** ADDITIVE (runes): the proc only happens while the target's health is below / above this % (Dark Harvest: below 50).
       *  Fight model: the fights in which the target's health passes through that window (with health spread evenly
       *  around the scenario's average: all of them or none). Damage calculator: the hit must start below / above it. */
      onlyBelowTargetHealthPercent?: number; onlyAboveTargetHealthPercent?: number }
  | { type: 'damageAmp'; percent: Amount | Num; appliesTo: 'all' | 'attacks' | 'abilities' | 'physical' | 'magic' | 'crits' | 'ultimate';
      uptime: Num; onlyBelowTargetHealthPercent?: number; onlyAboveTargetHealthPercent?: number;
      /** ADDITIVE (runes): for the damage calculator's combo - the amplifier switches on with the `afterHits`-th separate hit
       *  (First Strike: 1, including that hit; Press the Attack: 3 attacks, after that hit). The fight model uses `uptime`. */
      activation?: { afterHits: number; from: 'attacks' | 'attacksOrAbilities'; includesTrigger?: boolean };
      /** ADDITIVE (rune round 2): seconds the amplifier lasts once switched on (First Strike: 3). Combo only: it switches
       *  off when the combo's clock passes it. The fight model uses `uptime`. */
      duration?: number }
  | { type: 'penetration'; kind: PenetrationKind;
      amount: Amount | Num; uptime: Num; sharedWithAllies?: boolean;
      /** ADDITIVE (fix round 2): the amount is reached at full stacks and builds with the holder's hits. */
      ramp?: Ramp }
  | { type: 'heal'; amount: Amount; trigger: Trigger; percentOfDamageDealt?: Num;
      /** ADDITIVE: share of the heal that is actually useful (overheal, cut short), 0..1, default 1. */
      effectiveness?: Num }
  | { type: 'shield'; amount: Amount; trigger: Trigger; duration?: number;
      /** ADDITIVE: share of the shield that actually absorbs damage (decaying or early shields), 0..1, default 1. */
      effectiveness?: Num }
  | { type: 'damageReduction'; percent?: Num; flatPerHit?: Amount; appliesTo: 'all' | 'physical' | 'magic' | 'attacks' | 'abilities'; uptime: Num }
  /** ADDITIVE: increases healing and shielding RECEIVED by the holder (Spirit Visage) - not heal and shield power. */
  | { type: 'healingReceived'; percent: Num; uptime?: Num;
      /** Healing and shielding per fight from sources the model does not see (allies, runes), a tunable. */
      externalHealing?: Num }
  /** ADDITIVE (fix round 2): increases the healing and shielding the holder GIVES TO ALLIES by `percent` % (Moonstone
   *  Renewer's chain). Nothing for heals on the holder itself. Priced at the health rate like every heal on an ally. */
  | { type: 'healingGiven'; percent: Num; uptime?: Num }
  /** ADDITIVE: mana costs increased by `percentMore` % for `uptime` of the fight. A cost: its value is negative. */
  | { type: 'manaCost'; percentMore: Num; uptime?: Num }
  | { type: 'cooldownRefund'; ability: 'ultimate' | 'basic' | 'all';
      percent?: Amount | Num /* ADDITIVE: widened from Num so a refund can scale with a stat (Axiom Arc) */; seconds?: Num; trigger: Trigger }
  | { type: 'resource'; manaRestore: Amount; trigger: Trigger; effectiveness?: Num /* ADDITIVE: share of the restore that is useful */ }
  | { type: 'gold'; perMinute?: Num; flat?: Num }
  | { type: 'utility'; kind: UtilityKind;
      estimateGold: Num; rationale: string; appliesTo?: 'melee' | 'ranged' | 'both' }
  | { type: 'ignored'; reason: string };            // minion/monster/structure-only, quest flavour, cosmetic

export type Effect = EffectBase & EffectBody;
export type EffectType = Effect['type'];

export const EFFECT_TYPES: readonly EffectType[] = [
  'stat', 'statAmp', 'damage', 'damageAmp', 'penetration', 'heal', 'shield', 'damageReduction',
  'cooldownRefund', 'resource', 'gold', 'utility', 'ignored', 'healingReceived', 'manaCost', 'healingGiven',
];

export interface PassiveModel {
  ref: string;                                      // "<itemId>#<index>" matching items.json passives order
  name: string;
  kind: 'passive' | 'active';
  uniqueGroup?: string;                             // same group across items = does not stack
  effects: Effect[];                                // every sentence of the passive is covered by an effect or an `ignored`
}

export interface ItemModel {
  itemId: number;
  name: string;
  reviewedPatch: string;                            // "16.23.1"
  textHash: string;                                 // from the pipeline; mismatch = passive text changed since review
  tunables?: Record<string, Tunable>;
  passives: PassiveModel[];
  modelNotes?: string;                              // what is deliberately not modelled and why
  /** ADDITIVE: who realistically buys the item, where the stat block alone would pick implausible reference users. */
  referenceUsers?: ReferenceUsersHint;
}

/** The reason prefix that marks a stub effect awaiting an encoder. `npm run data:validate` counts these as `todo`. */
export const TODO_REASON_PREFIX = 'TODO';
