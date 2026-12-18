// Champion kit contract — docs/SPEC.md §4, verbatim. The only additions are the
// optional fields marked "ADDITIVE" below (reported to the orchestrator): Ratio.coeffScaling, AbilityKit.cooldownIgnoresHaste,
// AbilityKit.utilityShare / utilityRationale (second QA pass) and ChampionKit.notes.

export type RatioStat =
  | 'ap' | 'ad' | 'bonusAd' | 'baseAd'
  | 'maxHealth' | 'bonusHealth' | 'armor' | 'bonusArmor' | 'mr' | 'bonusMr'
  | 'maxMana' | 'bonusMana' | 'lethality' | 'critChance' | 'attackSpeed' | 'moveSpeed'
  // target-based
  | 'targetMaxHealth' | 'targetCurrentHealth' | 'targetMissingHealth';

export interface Ratio {
  stat: RatioStat;
  coeff: number | number[] /* per rank */;
  /**
   * ADDITIVE (not in SPEC §4): the coefficient itself grows with a champion stat, e.g.
   * "4% (+1% per 100 AP) of the target's max health" is
   * { stat: 'targetMaxHealth', coeff: 0.04, coeffScaling: [{ stat: 'ap', coeff: 0.0001 }] }.
   * Effective coefficient = coeff + Σ coeffScaling[i].coeff × stat_i. Consumers that ignore
   * this field under-count the AP/AD scaling of %-health damage but stay correct at zero bonus stats.
   */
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
  // with `hits` counts amount x hits, a `variantOf` group counts Σ variantWeight x amount (see rotation-check.json).
  /** player-facing name of this part ("Damage", "Damage per second", "Empowered damage", "Shield", "Heal", "Per dagger" ...). Every part has one. */
  label?: string;
  /**
   * set when this part is ONE of several mutually exclusive variants (normal vs empowered, edge vs centre, minimum vs maximum);
   * parts sharing a value are alternatives, not summed. Group ids are unique within one ability / passive.
   */
  variantOf?: string;
  /** the fight model's share of this alternative (0..1); the weights of one `variantOf` group sum to 1. Always present with variantOf. */
  variantWeight?: number;
  /**
   * ADDITIVE (coordinator follow-up): when this alternative applies, for the calculator to pick one (the fight model keeps
   * variantWeight). Always present with variantOf. Target-health conditions refer to the enemy (the dummy); a step threshold is
   * targetHealthBelowPercent on one alternative and targetHealthAbovePercent on the other; a value that grows linearly with the
   * target's missing health has targetHealthAbovePercent 100 (= at full health) on its minimum and targetHealthBelowPercent X on its
   * maximum (X = the health at which the maximum is reached, 0 when it runs to 0%), linear in between. Other selectors (the caster's
   * or an ally's health, charge, position, empowerment) are in `note`. Rules: src/variant-conditions.ts.
   */
  variantCondition?: { targetHealthBelowPercent?: number; targetHealthAbovePercent?: number; stacks?: number; empowered?: boolean; note?: string };
  /** set when the part is a modelling average rather than a game number ("average of 3 and 5 hits", "assumes 50 Fury"); the calculator flags it */
  blend?: string;
  /**
   * hits per cast the part's base / ratios apply to when the game number is per hit: the part's amount is then PER HIT and one
   * cast delivers amount x hits (per rank when an array). Absent = 1.
   */
  hits?: number | number[];
}

export interface AbilityKit {
  slot: 'Q' | 'W' | 'E' | 'R';
  name: string;
  maxRank: number;
  cooldown: number[];                         // per rank, seconds (the CURRENT field, see data-sources.md traps)
  cooldownStartsOnEnd?: boolean;
  cost: number[];
  costPerSecond?: number[];
  costType: 'mana' | 'energy' | 'health' | 'none' | 'other';
  isToggle: boolean;
  charges?: { max: number; recharge: number[] };
  targeting: 'single' | 'aoe' | 'global';
  maxTargets?: number;
  parts: EffectPart[];
  notes?: string[];
  /** ADDITIVE (not in SPEC §4): the cooldown (or, with `charges`, the recharge) is not reduced by ability haste (bin mCooldownNotAffectedByCDR / mAmmoNotAffectedByCDR). */
  cooldownIgnoresHaste?: boolean;
  /**
   * ADDITIVE (not in SPEC §4, second QA pass): the fraction (0-0.5) of the champion's total fight contribution attributed to this
   * ability when its value is NOT damage, healing or shielding (crowd control, global presence, invulnerability, stealth ...).
   * Intended meaning for the engine: treat it as if the ability contributed
   *     utilityShare × (rest of the champion's offense) ÷ (1 − utilityShare)
   * of additional output, gated by the ability's availability (for an ultimate: the ultimate availability factor).
   * "Rest of the champion's offense" includes this ability's own damage / heal / shield parts. Judgment values on a three-step scale
   * (0.10 minor, 0.20 significant, 0.30 defining) from src/utility.ts; documented in REVIEW.md.
   */
  utilityShare?: number;
  /** ADDITIVE: one line saying what the utility is (always present with utilityShare). */
  utilityRationale?: string;
  /**
   * ADDITIVE (release-fixlist D6): the ability's parts are delivered by the champion's next N basic attacks (empowered attacks,
   * attack resets with bonus damage, "next N attacks" buffs). The parts hold the TOTAL over those N attacks. The engine limits the
   * ability's hits to attacks the champion actually lands and adds no attacks for it. List and evidence: src/attack-modifiers.ts.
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
  /** ADDITIVE (docs/SPEC-damage.md §3): Data Dragon 16.23.1 spell image file name (championFull.json spells[i].image.full), served from img/spell/. */
  icon?: string;
  /**
   * ADDITIVE (rune round): crowd control this ability can apply to enemy champions (minion / monster-only effects left out;
   * conditional or empowered effects included). From the wiki ability templates' effect keywords cross-checked with the bin spell
   * tags; disagreements decided by hand (src/cc-overrides.ts, REVIEW.md §18). Absent = none.
   */
  cc?: CcType[];
  /** ADDITIVE (rune round): the ability can shield the caster. Absent = no. */
  selfShield?: boolean;
  /** ADDITIVE (rune round): the caster's own movement: a dash / leap, a blink (instant relocation), or none. */
  dash?: 'dash' | 'blink' | 'none';
}

/** ADDITIVE (rune round): crowd-control vocabulary of AbilityKit.cc. */
export type CcType = 'stun' | 'root' | 'knockup' | 'knockback' | 'pull' | 'suppression' | 'charm' | 'fear' | 'taunt' | 'sleep' | 'polymorph' | 'silence' | 'slow' | 'blind' | 'ground';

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
  autoUptime: number;                         // share of a fight spent basic-attacking (archetype default, overridable)
  abilities: { Q: AbilityKit; W: AbilityKit; E: AbilityKit; R: AbilityKit };
  /**
   * NOTE on arrays inside `passive.parts`: a passive has no rank, so `base` and array-valued
   * `coeff` hold 18 entries indexed by champion level (index 0 = level 1).
   */
  passive?: {
    name: string; parts: EffectPart[]; trigger: 'onHit' | 'perSecond' | 'onAbility' | 'none'; notes?: string[];
    /**
     * ADDITIVE (docs/SPEC-damage.md §3): Data Dragon 16.23.1 passive image file name (championFull.json passive.image.full), served
     * from img/passive/. Every champion has a passive object for it; one without damage / heal / shield parts has `parts: []` and
     * trigger 'none' (the fight model ignores it).
     */
    icon?: string;
    /** ADDITIVE (rune round): as on AbilityKit, for the champion's innate passive */
    cc?: CcType[]; selfShield?: boolean; dash?: 'dash' | 'blink' | 'none';
  };
  /**
   * ADDITIVE (release-fixlist D6): how the champion is actually itemised; selects the engine's standard-loadout template (falls back
   * to the archetype default when absent). Derived from the game's own recommended items (bin ItemRecommendationOverrideSet), the
   * kit's ratios and class data — rule in src/lib/buildstyle.ts, evidence table in REVIEW.md.
   */
  buildStyle?: 'crit' | 'onhit' | 'lethality' | 'bruiser' | 'ap-bruiser' | 'mage' | 'tank' | 'enchanter';
  /**
   * ADDITIVE (release-fixlist D6): a non-mana resource that limits casting (energy). `max` and the base regeneration come from the
   * bin (primaryAbilityResource); `regenPerSecond` is what the champion regains per second IN A FIGHT: the base regeneration plus the
   * kit's own energy refunds at the rate stated in the champion's notes. The rotation limits casts of costType 'energy' against
   * max + regenPerSecond x fight length, as it does for mana (no out-of-fight floor).
   */
  resourcePool?: { max: number; regenPerSecond: number };
  /**
   * ADDITIVE (rune round): summaries over the four abilities and the passive, for `requires` on rune / item effects:
   * hasImmobilize = any of stun, root, knockup, knockback, pull, suppression, charm, fear, taunt, sleep, polymorph;
   * hasSelfShield = any selfShield; hasDash = any dash or blink.
   */
  hasImmobilize?: boolean;
  hasSelfShield?: boolean;
  hasDash?: boolean;
  parseQuality: 'full' | 'partial' | 'fallback';
  overridesApplied: string[];
  icon: string;                               // file name under apps/web/public/img/champion/
  /** ADDITIVE (not in SPEC §4): champion-level modelling notes (why partial/fallback, autoUptime rationale, form handling). */
  notes?: string[];
}

export interface ChampionKitsFile {
  meta: {
    patch: string;
    generatedAt: string;
    counts: {
      champions: number;
      byParseQuality: Record<ChampionKit['parseQuality'], number>;
      byArchetype: Record<ChampionKit['archetype'], number>;
      overrides: number;
      abilitiesWithParts: number;
      abilitiesWithoutParts: number;
      toggles: number;
      utilityUltimates?: number;
      byBuildStyle?: Record<string, number>;
      attackModifiers?: number;
      healthCosts?: number;
      resourcePools?: number;
      withImmobilize?: number; withSelfShield?: number; withDash?: number;
    };
    sources: Record<string, string>;
    conventions: string[];
  };
  kits: ChampionKit[];
}
