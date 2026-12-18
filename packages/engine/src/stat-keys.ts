// SPEC §3 - stat vocabulary. Keep in sync with docs/SPEC.md.

export type StatKey =
  // stat-block stats (present in items.json `stats`)
  | 'health' | 'mana' | 'armor' | 'magicResist'
  | 'attackDamage' | 'abilityPower' | 'attackSpeedPercent'
  | 'critChancePercent' | 'critDamagePercent'
  | 'abilityHaste' | 'lethality' | 'armorPenPercent'
  | 'magicPenFlat' | 'magicPenPercent'
  | 'lifeStealPercent' | 'omnivampPercent'
  | 'moveSpeedFlat' | 'moveSpeedPercent'
  | 'baseHealthRegenPercent' | 'baseManaRegenPercent' | 'healthRegenFlatPerSecond'
  | 'healShieldPowerPercent' | 'tenacityPercent' | 'slowResistPercent'
  | 'goldPer10'
  // pseudo-stats that only passives grant
  | 'ultimateHaste' | 'basicAbilityHaste' | 'summonerSpellHaste'
  | 'onHitDamage' | 'physicalVampPercent';

export type Channel = 'offense' | 'defense' | 'utility';

export const STAT_KEYS: readonly StatKey[] = [
  'health', 'mana', 'armor', 'magicResist',
  'attackDamage', 'abilityPower', 'attackSpeedPercent',
  'critChancePercent', 'critDamagePercent',
  'abilityHaste', 'lethality', 'armorPenPercent',
  'magicPenFlat', 'magicPenPercent',
  'lifeStealPercent', 'omnivampPercent',
  'moveSpeedFlat', 'moveSpeedPercent',
  'baseHealthRegenPercent', 'baseManaRegenPercent', 'healthRegenFlatPerSecond',
  'healShieldPowerPercent', 'tenacityPercent', 'slowResistPercent',
  'goldPer10',
  'ultimateHaste', 'basicAbilityHaste', 'summonerSpellHaste',
  'onHitDamage', 'physicalVampPercent',
];

const STAT_KEY_SET: ReadonlySet<string> = new Set(STAT_KEYS);

export function isStatKey(k: string): k is StatKey {
  return STAT_KEY_SET.has(k);
}

/** Bonus stats granted by items, loadouts and passives, keyed by StatKey (percent keys in percentage points). */
export type StatBag = Partial<Record<StatKey, number>>;

export const STAT_LABELS: Record<StatKey, string> = {
  health: 'Health', mana: 'Mana', armor: 'Armor', magicResist: 'Magic Resist',
  attackDamage: 'Attack Damage', abilityPower: 'Ability Power', attackSpeedPercent: 'Attack Speed %',
  critChancePercent: 'Critical Strike Chance %', critDamagePercent: 'Critical Strike Damage %',
  abilityHaste: 'Ability Haste', lethality: 'Lethality', armorPenPercent: 'Armor Penetration %',
  magicPenFlat: 'Magic Penetration', magicPenPercent: 'Magic Penetration %',
  lifeStealPercent: 'Life Steal %', omnivampPercent: 'Omnivamp %',
  moveSpeedFlat: 'Move Speed', moveSpeedPercent: 'Move Speed %',
  baseHealthRegenPercent: 'Base Health Regen %', baseManaRegenPercent: 'Base Mana Regen %',
  healthRegenFlatPerSecond: 'Health Regen per second',
  healShieldPowerPercent: 'Heal and Shield Power %', tenacityPercent: 'Tenacity %', slowResistPercent: 'Slow Resist %',
  goldPer10: 'Gold per 10 seconds',
  ultimateHaste: 'Ultimate Haste', basicAbilityHaste: 'Basic Ability Haste', summonerSpellHaste: 'Summoner Spell Haste',
  onHitDamage: 'On-Hit Damage', physicalVampPercent: 'Physical Vamp %',
};
