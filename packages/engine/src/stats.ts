// Stat sheet: champion base stats at a level + bonus stats (items, loadout, passive grants) -> derived totals.

import { CONSTANTS } from './constants.ts';
import type { StatBag, StatKey } from './stat-keys.ts';
import type { ChampionKit, RatioStat } from './kit-types.ts';
import type { Scenario } from './types.ts';

/**
 * The holder's health in % for holder-health effects: exact (damage calculator), else the scenario's average, else the
 * average for the champion's role (CONSTANTS.HOLDER_AVG_HEALTH_BY_ROLE), else CONSTANTS.HOLDER_AVG_HEALTH_PERCENT.
 */
export function holderHealthPercent(S: Scenario, kit?: Pick<ChampionKit, 'archetype' | 'attackType'>): number {
  const byRole = kit ? CONSTANTS.HOLDER_AVG_HEALTH_BY_ROLE[kit.archetype]?.[kit.attackType] : undefined;
  return Math.max(0, Math.min(100, S.holderHealthPercent ?? S.holderAvgHealthPercent ?? byRole ?? CONSTANTS.HOLDER_AVG_HEALTH_PERCENT));
}

/** Per-level growth multiplier: how many "growths" a champion has received at `level`. */
export function growthFactor(level: number): number {
  const n = Math.max(0, level - 1);
  return n * (CONSTANTS.GROWTH_A + CONSTANTS.GROWTH_B * n);
}

export function baseAt(pair: [number, number], level: number): number {
  return pair[0] + pair[1] * growthFactor(level);
}

export interface Derived {
  level: number;
  ranged: boolean;
  baseAD: number; bonusAD: number; AD: number;
  AP: number;
  baseHealth: number; bonusHealth: number; health: number;
  baseMana: number; bonusMana: number; mana: number;
  baseArmor: number; bonusArmor: number; armor: number;
  baseMR: number; bonusMR: number; mr: number;
  attackSpeed: number;           // attacks per second
  bonusAttackSpeedPercent: number;
  critChance: number;            // 0..1, capped
  critMultiplier: number;        // 2 + bonus crit damage
  abilityHaste: number; ultimateHaste: number; basicAbilityHaste: number;
  lethality: number; armorPenPercent: number; magicPenFlat: number; magicPenPercent: number;
  lifeSteal: number; omnivamp: number; physicalVamp: number;   // fractions
  healShieldPower: number;       // fraction
  onHitDamage: number;
  moveSpeed: number;
  healthRegenPerSecond: number; manaRegenPerSecond: number;
}

const g = (bag: StatBag, k: StatKey): number => bag[k] ?? 0;

/**
 * Unit convention for kit.base.healthRegen / manaRegen: per 5 seconds (the Data Dragon convention).
 * Values that are clearly per second (below 1.6 at level 1 for health, see kits docs) are still treated per 5 s;
 * regeneration is a rounding error inside a 10 s fight, so the convention does not move any number that matters,
 * except mana regen, which feeds the mana supply over the whole fight interval.
 */
export const REGEN_PER_SECOND_DIVISOR = 5;

export function derive(kit: ChampionKit, level: number, bag: StatBag): Derived {
  const b = kit.base;
  const baseAD = baseAt(b.attackDamage, level);
  const bonusAD = g(bag, 'attackDamage');
  const baseHealth = baseAt(b.health, level);
  const bonusHealth = g(bag, 'health');
  const baseMana = kit.usesMana ? baseAt(b.mana, level) : 0;
  const bonusMana = kit.usesMana ? g(bag, 'mana') : 0;
  const baseArmor = baseAt(b.armor, level);
  const bonusArmor = g(bag, 'armor');
  const baseMR = baseAt(b.magicResist, level);
  const bonusMR = g(bag, 'magicResist');
  const bonusAS = b.attackSpeedGrowthPercent * growthFactor(level) + g(bag, 'attackSpeedPercent');
  const ratio = b.attackSpeedRatio || b.attackSpeed;
  const attackSpeed = Math.min(CONSTANTS.ATTACK_SPEED_CAP, b.attackSpeed + ratio * bonusAS / 100);
  const baseHpRegen = baseAt(b.healthRegen, level) / REGEN_PER_SECOND_DIVISOR;
  const baseMpRegen = kit.usesMana ? baseAt(b.manaRegen, level) / REGEN_PER_SECOND_DIVISOR : 0;
  return {
    level,
    ranged: kit.attackType === 'ranged',
    baseAD, bonusAD, AD: baseAD + bonusAD,
    AP: g(bag, 'abilityPower'),
    baseHealth, bonusHealth, health: baseHealth + bonusHealth,
    baseMana, bonusMana, mana: baseMana + bonusMana,
    baseArmor, bonusArmor, armor: baseArmor + bonusArmor,
    baseMR, bonusMR, mr: baseMR + bonusMR,
    attackSpeed,
    bonusAttackSpeedPercent: bonusAS,
    critChance: Math.max(0, Math.min(1, g(bag, 'critChancePercent') / 100)),
    critMultiplier: CONSTANTS.CRIT_MULTIPLIER + g(bag, 'critDamagePercent') / 100,
    abilityHaste: g(bag, 'abilityHaste'),
    ultimateHaste: g(bag, 'ultimateHaste'),
    basicAbilityHaste: g(bag, 'basicAbilityHaste'),
    lethality: g(bag, 'lethality'),
    armorPenPercent: Math.min(100, g(bag, 'armorPenPercent')),
    magicPenFlat: g(bag, 'magicPenFlat'),
    magicPenPercent: Math.min(100, g(bag, 'magicPenPercent')),
    lifeSteal: g(bag, 'lifeStealPercent') / 100,
    omnivamp: g(bag, 'omnivampPercent') / 100,
    physicalVamp: g(bag, 'physicalVampPercent') / 100,
    healShieldPower: g(bag, 'healShieldPowerPercent') / 100,
    onHitDamage: g(bag, 'onHitDamage'),
    moveSpeed: (b.moveSpeed + g(bag, 'moveSpeedFlat')) * (1 + g(bag, 'moveSpeedPercent') / 100),
    healthRegenPerSecond: baseHpRegen * (1 + g(bag, 'baseHealthRegenPercent') / 100) + g(bag, 'healthRegenFlatPerSecond'),
    manaRegenPerSecond: baseMpRegen * (1 + g(bag, 'baseManaRegenPercent') / 100),
  };
}

/**
 * The stats derive() caps, as the number of points on the bag beyond which a point does nothing (crit chance 100%,
 * percent armor and magic penetration 100%, bonus attack speed up to the 2.5 attacks-per-second cap at this level -
 * the level's own attack-speed growth counts towards it). Builds attribute points over a cap to nothing (engine.ts).
 */
export const CAPPED_STATS = ['critChancePercent', 'attackSpeedPercent', 'armorPenPercent', 'magicPenPercent'] as const;
export type CappedStat = typeof CAPPED_STATS[number];
export function statCaps(kit: ChampionKit, level: number): Record<CappedStat, number> {
  const b = kit.base;
  const ratio = b.attackSpeedRatio || b.attackSpeed;
  const asCap = ratio > 0 ? (CONSTANTS.ATTACK_SPEED_CAP - b.attackSpeed) / ratio * 100 - b.attackSpeedGrowthPercent * growthFactor(level) : Infinity;
  return { critChancePercent: 100, attackSpeedPercent: Math.max(0, asCap), armorPenPercent: 100, magicPenPercent: 100 };
}

/** Value of a ratio stat for the holder (or the scenario target, for target-based ratios). */
export function ratioStatValue(stat: RatioStat, d: Derived, S: Scenario, kit?: Pick<ChampionKit, 'archetype' | 'attackType'>): number {
  switch (stat) {
    case 'ap': return d.AP;
    case 'ad': return d.AD;
    case 'bonusAd': return d.bonusAD;
    case 'baseAd': return d.baseAD;
    case 'maxHealth': return d.health;
    case 'bonusHealth': return d.bonusHealth;
    case 'armor': return d.armor;
    case 'bonusArmor': return d.bonusArmor;
    case 'mr': return d.mr;
    case 'bonusMr': return d.bonusMR;
    case 'maxMana': return d.mana;
    case 'bonusMana': return d.bonusMana;
    case 'lethality': return d.lethality;
    case 'critChance': return d.critChance;          // fraction 0..1
    case 'attackSpeed': return d.attackSpeed;        // attacks per second
    case 'moveSpeed': return d.moveSpeed;
    case 'targetMaxHealth': return S.target.maxHealth;
    case 'targetCurrentHealth': return S.target.maxHealth * S.target.avgHealthPercent / 100;
    case 'targetMissingHealth': return S.target.maxHealth * (1 - S.target.avgHealthPercent / 100);
    case 'holderMissingHealth': return d.health * (1 - holderHealthPercent(S, kit) / 100);
  }
}

/** Total and bonus amount of a StatKey on the sheet, for `statAmp` effects and the stat sheet shown in the UI. */
export function statTotals(stat: StatKey, d: Derived, bag: StatBag): { total: number; bonus: number } {
  switch (stat) {
    case 'attackDamage': return { total: d.AD, bonus: d.bonusAD };
    case 'abilityPower': return { total: d.AP, bonus: d.AP };
    case 'health': return { total: d.health, bonus: d.bonusHealth };
    case 'mana': return { total: d.mana, bonus: d.bonusMana };
    case 'armor': return { total: d.armor, bonus: d.bonusArmor };
    case 'magicResist': return { total: d.mr, bonus: d.bonusMR };
    case 'attackSpeedPercent': return { total: d.bonusAttackSpeedPercent, bonus: bag.attackSpeedPercent ?? 0 };
    default: return { total: bag[stat] ?? 0, bonus: bag[stat] ?? 0 };
  }
}

export function addBag(a: StatBag, b: StatBag, scale = 1): StatBag {
  const out: StatBag = { ...a };
  for (const k in b) {
    const key = k as StatKey;
    out[key] = (out[key] ?? 0) + (b[key] ?? 0) * scale;
  }
  return out;
}

export function withStat(bag: StatBag, k: StatKey, delta: number): StatBag {
  return { ...bag, [k]: (bag[k] ?? 0) + delta };
}

/** Human-readable stat sheet for BuildValuation.stats. */
export function statSheet(d: Derived): Record<string, number> {
  return {
    level: d.level,
    health: d.health, mana: d.mana, armor: d.armor, magicResist: d.mr,
    attackDamage: d.AD, bonusAttackDamage: d.bonusAD, abilityPower: d.AP,
    attackSpeed: d.attackSpeed, critChancePercent: d.critChance * 100, critDamageMultiplier: d.critMultiplier,
    abilityHaste: d.abilityHaste, ultimateHaste: d.ultimateHaste, basicAbilityHaste: d.basicAbilityHaste,
    lethality: d.lethality, armorPenPercent: d.armorPenPercent, magicPenFlat: d.magicPenFlat, magicPenPercent: d.magicPenPercent,
    lifeStealPercent: d.lifeSteal * 100, omnivampPercent: d.omnivamp * 100, physicalVampPercent: d.physicalVamp * 100,
    healShieldPowerPercent: d.healShieldPower * 100, onHitDamage: d.onHitDamage,
    moveSpeed: d.moveSpeed, healthRegenPerSecond: d.healthRegenPerSecond, manaRegenPerSecond: d.manaRegenPerSecond,
  };
}
