// SPEC §4 - champion kit types.
// Local copy of the frozen contract so the engine stays dependency-free and browser-safe.
// The kits agent owns packages/kits/src/types.ts; the two must stay structurally identical
// (packages/engine/test/kit-contract.test.ts checks the generated file against this shape).
// Conventions (from the kits generator): ability arrays have maxRank entries; passive part arrays have 18 entries
// indexed by champion level; regen is per 5 seconds; a part is what one cast delivers to ONE target.

export type RatioStat =
  | 'ap' | 'ad' | 'bonusAd' | 'baseAd'
  | 'maxHealth' | 'bonusHealth' | 'armor' | 'bonusArmor' | 'mr' | 'bonusMr'
  | 'maxMana' | 'bonusMana' | 'lethality' | 'critChance' | 'attackSpeed' | 'moveSpeed'
  // target-based
  | 'targetMaxHealth' | 'targetCurrentHealth' | 'targetMissingHealth'
  // ADDITIVE (rune round 2, item / rune models only): the holder's missing health (Scenario.holderAvgHealthPercent /
  // holderHealthPercent; default CONSTANTS.HOLDER_AVG_HEALTH_PERCENT)
  | 'holderMissingHealth';

export interface Ratio {
  stat: RatioStat;
  coeff: number | number[] /* per rank */;
  /** ADDITIVE (kits agent): the coefficient itself grows with a champion stat,
   *  effective coefficient = coeff + Σ coeffScaling[i].coeff × stat_i. */
  coeffScaling?: { stat: RatioStat; coeff: number | number[] }[];
}

export interface EffectPart {                 // one damage / heal / shield component
  kind: 'damage' | 'heal' | 'shield';
  damageType?: 'physical' | 'magic' | 'true';
  base: number[];                             // per rank
  ratios: Ratio[];
  perSecond?: boolean;                        // amount is per second while active
  duration?: number;                          // seconds of a DoT / channel / zone
  appliesOnHit?: boolean;
  canCrit?: boolean;
  recipient?: 'enemy' | 'self' | 'ally';
  hitShare?: number;                          // 0..1 realistically landed (override; default 1)
  // ---- ADDITIVE (docs/SPEC-damage.md §1, damage calculator). None of these changes what the fight model counts: a part
  // with `hits` counts amount × hits, a `variantOf` group counts Σ variantWeight × amount (rotation.ts partAmount / variantWeights).
  /** player-facing name of this part ("Damage", "Damage per second", "Empowered damage", "Shield", "Heal", "Per dagger" ...). */
  label?: string;
  /** set when this part is ONE of several mutually exclusive variants; parts sharing a value are alternatives, not summed. */
  variantOf?: string;
  /** the fight model's share of this alternative (0..1); the weights of one `variantOf` group sum to 1. */
  variantWeight?: number;
  /**
   * when this alternative applies, for the calculator to pick one (the fight model keeps variantWeight); target-health
   * conditions refer to the enemy. Rules: packages/kits/src/variant-conditions.ts. Not read by the engine yet.
   */
  variantCondition?: { targetHealthBelowPercent?: number; targetHealthAbovePercent?: number; stacks?: number; empowered?: boolean; note?: string };
  /** set when the part is a modelling average rather than a game number; the calculator flags it. */
  blend?: string;
  /** hits per cast when the game number is per hit: the amount is per hit and one cast delivers amount × hits (per rank when an array). */
  hits?: number | number[];
}

export interface AbilityKit {
  slot: 'Q' | 'W' | 'E' | 'R';
  /** ADDITIVE (kits agent, rune round 2): crowd control the ability applies (stun, root, knockup, …, slow), whether it
   *  shields its caster, whether it dashes or blinks. Absent on kits generated before the flags landed. */
  cc?: string[];
  selfShield?: boolean;
  dash?: 'dash' | 'blink' | 'none';
  name: string;
  maxRank: number;
  cooldown: number[];                         // per rank, seconds
  cooldownStartsOnEnd?: boolean;
  cost: number[];
  costPerSecond?: number[];
  costType: 'mana' | 'energy' | 'health' | 'none' | 'other';
  isToggle: boolean;
  charges?: { max: number; recharge: number[] };
  /** ADDITIVE (kits agent): cooldown / recharge is not reduced by ability haste. */
  cooldownIgnoresHaste?: boolean;
  targeting: 'single' | 'aoe' | 'global';
  maxTargets?: number;
  parts: EffectPart[];
  notes?: string[];
  /**
   * ADDITIVE (kits QA): the fraction (0-0.5) of the champion's total fight contribution attributed to this ability when
   * its value is NOT damage, healing or shielding (crowd control, global presence, invulnerability ...). The engine
   * reads it on the ultimate only: it adds utilityShare ÷ (1 − utilityShare) × (the champion's output at its standard
   * loadout) of output, gated by ultimate availability (rotation.ts; model.md "The ultimate").
   */
  utilityShare?: number;
  /** ADDITIVE: one line saying what the utility is (always present with utilityShare). */
  utilityRationale?: string;
  /**
   * ADDITIVE (release-fixlist D6): the ability's parts are delivered by the next `attacks` basic attacks (Cho'Gath E,
   * Skarner Q, every "next attack(s)" ability). One cast still delivers the parts once in total; the engine limits the
   * casts to (attacks the champion lands) ÷ `attacks`, takes no casting time for them and adds no attacks.
   */
  attackModifier?: { attacks: number };
  /**
   * ADDITIVE (fix round 3): health the caster pays per cast, on top of `cost` (which stays the mana / energy cost; for
   * `costType: 'health'` abilities `cost` is 0 and this field carries the cost): base[rank] + Σ ratio × the caster's stat
   * (`maxHealth` for "x% of maximum health", `ad` for Olaf) + percentCurrent[rank] % of the caster's CURRENT health.
   * The engine takes the health out of the caster's effective health and out of what a cast is worth, and caps the
   * health spent per fight (engine constant HEALTH_COST_POOL_SHARE). Values are averages where the game refunds or
   * reduces the cost (the override says how).
   */
  healthCost?: { base?: number[]; ratios?: Ratio[]; percentCurrent?: number[] };
  /** ADDITIVE (docs/SPEC-damage.md §3): Data Dragon spell image file name, served from img/spell/. */
  icon?: string;
}

export interface ChampionKit {
  id: string;                                 // Data Dragon id, e.g. "Karthus", "MonkeyKing"
  key: number;
  name: string;
  tags: string[];                             // Data Dragon class tags
  archetype: 'marksman' | 'mage' | 'assassin' | 'fighter' | 'tank' | 'enchanter';
  adaptive: 'physical' | 'magic';
  attackType: 'melee' | 'ranged';
  attackRange: number;
  resource: string;                           // 'Mana', 'Energy', 'None', ...
  usesMana: boolean;
  base: {                                     // level-1 value and per-level growth
    health: [number, number]; mana: [number, number];
    armor: [number, number]; magicResist: [number, number];
    attackDamage: [number, number];
    attackSpeed: number; attackSpeedRatio: number; attackSpeedGrowthPercent: number;
    healthRegen: [number, number]; manaRegen: [number, number];
    moveSpeed: number;
  };
  autoUptime: number;                         // share of a fight spent basic-attacking
  abilities: { Q: AbilityKit; W: AbilityKit; E: AbilityKit; R: AbilityKit };
  passive?: { name: string; parts: EffectPart[]; trigger: 'onHit' | 'perSecond' | 'onAbility' | 'none'; notes?: string[];
    /** ADDITIVE (docs/SPEC-damage.md §3): Data Dragon passive image file name, served from img/passive/. */
    icon?: string;
    /** ADDITIVE (kits agent, rune round 2): as on AbilityKit */
    cc?: string[]; selfShield?: boolean; dash?: 'dash' | 'blink' | 'none' };
  parseQuality: 'full' | 'partial' | 'fallback';
  overridesApplied: string[];
  icon: string;                               // file name under apps/web/public/img/champion/
  /** ADDITIVE (kits agent): champion-level modelling notes. */
  notes?: string[];
  /**
   * ADDITIVE (release-fixlist D6): what the champion builds; selects the standard-loadout template and the default
   * playstyle (offenseShare). Absent = the archetype default with the AD / AP variant read from the kit's ratios.
   */
  buildStyle?: BuildStyle;
  /**
   * ADDITIVE (release-fixlist D6): a resource other than mana that limits casts (energy). Abilities with
   * `costType: 'energy'` are limited by it exactly as mana limits mana users, without the out-of-fight floor.
   */
  resourcePool?: { max: number; regenPerSecond: number };
  /** ADDITIVE (kits agent, rune round 2): the kit immobilises / shields itself / dashes or blinks (any ability or the
   *  passive). Read by `requires: { hasImmobilize, hasSelfShield, hasDash }` of item and rune models. */
  hasImmobilize?: boolean;
  hasSelfShield?: boolean;
  hasDash?: boolean;
}

export type BuildStyle = 'crit' | 'onhit' | 'lethality' | 'bruiser' | 'ap-bruiser' | 'mage' | 'tank' | 'enchanter';

export type Archetype = ChampionKit['archetype'];
export type AbilitySlot = 'Q' | 'W' | 'E' | 'R';
