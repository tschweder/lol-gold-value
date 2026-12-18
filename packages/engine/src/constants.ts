// Every modelling constant the engine uses that is NOT read from game data.
// Each one is explained in packages/engine/docs/model.md ("Constants chosen by judgment").

export const CONSTANTS = {
  // --- game rules not present in the data snapshot (general game mechanics)
  /** Per-level stat growth: stat = base + growth × (L − 1) × (0.7025 + 0.0175 × (L − 1)). */
  GROWTH_A: 0.7025,
  GROWTH_B: 0.0175,
  /** Attack speed cap. */
  ATTACK_SPEED_CAP: 2.5,
  /** Base critical strike multiplier (wiki "Critical strike": 200% since V26.01; champion-assessment.json has 2 for every champion). */
  CRIT_MULTIPLIER: 2,
  /** Energized: stacks needed for a proc, stacks per basic attack (Statikk Shiv text: "9 bonus ... for a total of 15" → 6), units moved per stack. */
  ENERGIZED_MAX_STACKS: 100,
  ENERGIZED_STACKS_PER_ATTACK: 6,
  ENERGIZED_UNITS_PER_STACK: 24,

  // --- rotation model
  /** No ability is cast more often than once per this many seconds (cast time + animation). */
  MIN_CAST_INTERVAL: 1,
  /** Seconds one ability cast takes away from everything else. Casting time available = (1 − autoUptime) × fight. */
  CAST_TIME: 0.5,
  /**
   * Weight of damage dealt to enemies other than the main target (release-fixlist D6). An area ability that hits
   * `n` enemies counts as 1 + weight × (n − 1) targets. Damage on a second champion is real but worth less than
   * damage on the one being killed; at 1 single-target mages ranked below area mages purely by the ×1.5.
   */
  /**
   * A champion's own health during a fight, as a share of its pool: one half on average, the same convention as the
   * target's average health in the scenarios. Used for ability costs that are a share of CURRENT health.
   */
  OWN_AVERAGE_HEALTH_SHARE: 0.5,
  /**
   * Health a champion spends on ability costs in one fight, at most, as a share of its pool: half of the health it
   * has on average during the fight (0.5 × OWN_AVERAGE_HEALTH_SHARE). The other half is what enemies take.
   * Without a limit the model lets Soraka pay for 7.7 Astral Infusions in ten seconds.
   */
  HEALTH_COST_POOL_SHARE: 0.25,
  SECONDARY_TARGET_WEIGHT: 0.5,
  /** A `global` ability that is flagged to hit everyone (maxTargets ≥ 5) hits min(5, this × scenario.targetsHit) enemies. */
  GLOBAL_TARGET_FACTOR: 2,
  /**
   * Mana at the start of a fight. The previous fight (or wave) left the champion with one of these shares of the mana
   * pool, equally likely; then mana regenerates for the time between fights, up to a full pool. In each state the
   * rotation keeps the casts that give the most output per mana.
   */
  MANA_START_STATES: [0.2, 0.4, 0.6, 0.8] as readonly number[],
  /** Mean of MANA_START_STATES: mana restored per fight ÷ this = the maximum mana that would supply it (resource effects). */
  MANA_POOL_SHARE: 0.5,
  /**
   * Mana outside the fight. The fight model only sees mana when one ten-second fight runs dry, which is true for a
   * quarter of the mana users; what mana mostly pays for (waves, poke, trades between fights) is outside it. So for a
   * champion that uses mana, the fit of `mana` and `baseManaRegenPercent` is never below this floor: max(model fit,
   * floor). It is an assumption, not a result. Grounding (scratch study on the 145 mana users, all three stages):
   * the median champion's most efficient basic ability deals 3.2 / 5.0 / 6.3 damage per mana (early / mid / late)
   * where a point of maximum mana gives the stat's reference users 0.20 / 0.30 / 0.44 fight damage; if the pool is
   * spent on such casts once every four to six fight intervals and out-of-fight damage is worth 15% of fight damage,
   * a point of mana is worth 0.36 to 0.63 of the reference. 84% of mana users would spend more than they regenerate
   * casting their basic abilities at a quarter of the cooldown rate between fights, so the floor applies to all of them.
   */
  MANA_OUT_OF_FIGHT_FLOOR: 0.5,
  /**
   * What one point of the holder's own effective health gained in a fight (self heals and shields from abilities,
   * vamp) is worth, in points of damage, when the rotation decides which casts to keep under a time or mana limit.
   * It is the gold ratio of the two, (GPE ÷ typical effective health) ÷ (GPO ÷ typical offense): 0.25 to 0.48 over
   * the nine presets, 0.42 at the default one.
   */
  SELF_HEAL_CAST_WEIGHT: 0.4,
  /** Share of the fight a toggle ability is switched on (in range, worth its cost). */
  TOGGLE_UPTIME: 0.7,
  /** Share of a fight spent moving, for Energized stacks. */
  MOVING_SHARE: 0.5,

  // --- defense model
  /** Incoming hits per second on the holder during a fight (for flat per-hit damage reduction and on-take-damage triggers). */
  HITS_TAKEN_PER_SECOND: 1.5,
  /**
   * ADDITIVE (rune round 2): the holder's average health in a fight, %, for holder-health conditions and ratios (Last
   * Stand, Second Wind, Absolute Focus). The same assumption the presets make for the target (avgHealthPercent 50):
   * health spread evenly over the bar during a fight. A modelling assumption, not a game number; a scenario may set
   * holderAvgHealthPercent.
   */
  HOLDER_AVG_HEALTH_PERCENT: 50,
  /**
   * ADDITIVE (rune round 3): the holder's average health in a fight by role, % - used instead of the flat 50 whenever the
   * champion is known. Judgment values: the front line takes the hits and spends the fight low, ranged back-liners and
   * enchanters stay high; health is spread evenly around the average as for the target (an average of 75 = the fight
   * between 50% and 100%, of 45 = between 0% and 90%). Below 60%: fighter / tank (melee) 67% of the fight, assassin
   * 60%, ranged marksman 20%. Above 70%: ranged marksman / enchanter 60%, ranged mage 50%, melee fighter / tank 22%.
   */
  HOLDER_AVG_HEALTH_BY_ROLE: {
    marksman: { melee: 60, ranged: 75 },
    mage: { melee: 55, ranged: 70 },
    enchanter: { melee: 65, ranged: 75 },
    assassin: { melee: 50, ranged: 60 },
    fighter: { melee: 45, ranged: 55 },
    tank: { melee: 45, ranged: 50 },
  } as Record<string, { melee: number; ranged: number }>,
  /** Share of incoming physical damage that comes from basic attacks. */
  ATTACK_SHARE_OF_PHYSICAL: 0.7,
  /** A shield needs about this many seconds under fire to be fully used; shorter shields are scaled down. */
  SHIELD_FULL_USE_SECONDS: 2,


  // --- conventions shared by item encodings (packages/models/ENCODING-GUIDE.md, "Conventions")
  /** Share of the permanent move-speed price that in-combat-only speed is worth per second of fight (no map movement). Same factor as the slow yardstick. */
  COMBAT_MOVE_SPEED_FACTOR: 0.5,
  /** 1 adaptive force = 1 ability power or this much attack damage. */
  ADAPTIVE_AD_PER_POINT: 0.6,

  // --- allies
  /** Share of allied damage that lands on the target the holder debuffed (shared shred). */
  ALLY_DAMAGE_ON_TARGET: 0.5,
  /** Share of allied damage that is physical (and, separately, magic). */
  ALLY_DAMAGE_TYPE_SHARE: 0.5,

  // --- triggers the kit data cannot answer
  /** Immobilising effects landed per fight by archetype (kits carry no crowd-control flags). */
  IMMOBILIZE_PER_FIGHT: { tank: 2, enchanter: 1.5, mage: 1.5, fighter: 1, assassin: 0.5, marksman: 0.5 } as Record<string, number>,

  // --- valuation
  /**
   * What ΔO and ΔE are divided by before they are converted to gold.
   * 'roster' = the roster-average offense / effective health at the standard loadouts (a point of damage is worth the
   *            same gold whoever deals it);
   * 'own'    = the champion's own offense / effective health at its standard loadout (SPEC §6.2 as literally written).
   * See docs/model.md "Why gains are measured against the roster average".
   */
  NORMALISATION: 'roster' as 'roster' | 'own',
  /** Stat fit clamp (SPEC §6.3). */
  FIT_MIN: 0,
  FIT_MAX: 2.5,
  /** Share of champions in a reference set (top quartile). */
  REFERENCE_QUANTILE: 0.25,
  /**
   * Users of a stat (release-fixlist D2): champions who gain at least this share of what the 90th-percentile champion
   * gains per point. The reference (fit 1) is the MEDIAN over the users: the typical buyer, not the elite.
   */
  STAT_USER_THRESHOLD: 0.2,
  STAT_USER_PERCENTILE: 0.9,
  /**
   * The users of a stat are its buyers: the champions whose standard loadout contains the stat (and who pass the
   * threshold above). With fewer buyers than this the threshold alone decides (stats no template contains).
   */
  STAT_USER_MIN_BUYERS: 5,
  /**
   * The exchange rates are anchored on the stats gold is actually spent on (release-fixlist D4): the price of 1% for a
   * basket that spends equal gold on each anchor (the harmonic mean of the anchors' rates).
   */
  GPO_ANCHORS: ['attackDamage', 'abilityPower'] as readonly string[],
  GPE_ANCHORS: ['health'] as readonly string[],
  /** Starting value of the ally-heal weight (damage-equivalents per point of health given to an ally) before it is solved per scenario. */
  ALLY_HEAL_WEIGHT_START: 0.7,
  /** The declared costs of an optional active are capped at this share of what the active gives the champion (release-fixlist D7, judgment call 6). */
  ACTIVE_COST_CAP_SHARE: 0.5,
  /** A build holds at most this many items. */
  MAX_BUILD_ITEMS: 6,
  /** Display cap of an effect's fit (this champion's value ÷ the generic value); the gold is never capped. */
  EFFECT_FIT_DISPLAY_MAX: 9.99,
  /** An item's reference users are never fewer than this (or than the eligible champions), and a hint that would
   *  leave fewer eligible champions than this is ignored. */
  REFERENCE_MIN_SIZE: 3,
  /** Share trimmed from each end before averaging over a reference set (protects against kit-data outliers). */
  TRIM_SHARE: 0.1,
} as const;

/** Finite-difference step per stat: the amount of the cheapest item that sells the stat. */
export const ELASTICITY_STEP: Record<string, number> = {
  health: 150, mana: 300, armor: 15, magicResist: 20,
  attackDamage: 10, abilityPower: 20, attackSpeedPercent: 10,
  critChancePercent: 15, critDamagePercent: 10,
  abilityHaste: 10, lethality: 10, armorPenPercent: 10,
  magicPenFlat: 10, magicPenPercent: 10,
  lifeStealPercent: 5, omnivampPercent: 5, physicalVampPercent: 5,
  baseManaRegenPercent: 50, healShieldPowerPercent: 8,
  ultimateHaste: 10, basicAbilityHaste: 10, onHitDamage: 15,
  baseHealthRegenPercent: 100, healthRegenFlatPerSecond: 1,
  moveSpeedFlat: 25, moveSpeedPercent: 4, tenacityPercent: 10, slowResistPercent: 10, goldPer10: 1, summonerSpellHaste: 10,
};
