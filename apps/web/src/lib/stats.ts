import type { StatKey } from '@/engine';

export type StatGroup = 'ad' | 'ap' | 'as' | 'crit' | 'haste' | 'health' | 'armor' | 'mr' | 'pen' | 'sustain' | 'mana' | 'ms' | 'support';

export interface StatMeta { label: string; abbr: string; unit: '' | '%'; group?: StatGroup }

export const STAT: Record<StatKey, StatMeta> = {
  health: { label: 'Health', abbr: 'HP', unit: '', group: 'health' },
  mana: { label: 'Mana', abbr: 'MANA', unit: '', group: 'mana' },
  armor: { label: 'Armor', abbr: 'AR', unit: '', group: 'armor' },
  magicResist: { label: 'Magic resist', abbr: 'MR', unit: '', group: 'mr' },
  attackDamage: { label: 'Attack damage', abbr: 'AD', unit: '', group: 'ad' },
  abilityPower: { label: 'Ability power', abbr: 'AP', unit: '', group: 'ap' },
  attackSpeedPercent: { label: 'Attack speed', abbr: 'AS', unit: '%', group: 'as' },
  critChancePercent: { label: 'Crit chance', abbr: 'CRIT', unit: '%', group: 'crit' },
  critDamagePercent: { label: 'Crit damage', abbr: 'CDMG', unit: '%', group: 'crit' },
  abilityHaste: { label: 'Ability haste', abbr: 'AH', unit: '', group: 'haste' },
  lethality: { label: 'Lethality', abbr: 'LETH', unit: '', group: 'pen' },
  armorPenPercent: { label: 'Armor penetration', abbr: 'APEN', unit: '%', group: 'pen' },
  magicPenFlat: { label: 'Magic penetration', abbr: 'MPEN', unit: '', group: 'pen' },
  magicPenPercent: { label: 'Magic penetration %', abbr: 'MPEN%', unit: '%', group: 'pen' },
  lifeStealPercent: { label: 'Life steal', abbr: 'LS', unit: '%', group: 'sustain' },
  omnivampPercent: { label: 'Omnivamp', abbr: 'OV', unit: '%', group: 'sustain' },
  moveSpeedFlat: { label: 'Move speed', abbr: 'MS', unit: '', group: 'ms' },
  moveSpeedPercent: { label: 'Move speed', abbr: 'MS%', unit: '%', group: 'ms' },
  baseHealthRegenPercent: { label: 'Base health regen', abbr: 'HP5', unit: '%', group: 'sustain' },
  baseManaRegenPercent: { label: 'Base mana regen', abbr: 'MP5', unit: '%', group: 'mana' },
  healthRegenFlatPerSecond: { label: 'Health regen per second', abbr: 'HP/s', unit: '', group: 'sustain' },
  healShieldPowerPercent: { label: 'Heal & shield power', abbr: 'HSP', unit: '%', group: 'support' },
  tenacityPercent: { label: 'Tenacity', abbr: 'TEN', unit: '%' },
  slowResistPercent: { label: 'Slow resist', abbr: 'SR', unit: '%' },
  goldPer10: { label: 'Gold per 10 s', abbr: 'G10', unit: '', group: 'support' },
  ultimateHaste: { label: 'Ultimate haste', abbr: 'ULT', unit: '', group: 'haste' },
  basicAbilityHaste: { label: 'Basic ability haste', abbr: 'BH', unit: '', group: 'haste' },
  summonerSpellHaste: { label: 'Summoner spell haste', abbr: 'SH', unit: '' },
  onHitDamage: { label: 'On-hit damage', abbr: 'OH', unit: '' },
  physicalVampPercent: { label: 'Physical vamp', abbr: 'PV', unit: '%', group: 'sustain' },
};

export const statMeta = (s: string): StatMeta => STAT[s as StatKey] ?? { label: s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()), abbr: s.slice(0, 2).toUpperCase(), unit: '' };

export const STAT_GROUPS: { id: StatGroup; label: string; words: string[] }[] = [
  { id: 'ad', label: 'AD', words: ['ad', 'attack damage', 'damage'] },
  { id: 'ap', label: 'AP', words: ['ap', 'ability power'] },
  { id: 'as', label: 'Attack speed', words: ['as', 'attack speed'] },
  { id: 'crit', label: 'Crit', words: ['crit', 'critical', 'crit chance'] },
  { id: 'haste', label: 'Haste', words: ['haste', 'ah', 'ability haste', 'cdr', 'cooldown'] },
  { id: 'health', label: 'Health', words: ['hp', 'health'] },
  { id: 'armor', label: 'Armor', words: ['armor', 'armour'] },
  { id: 'mr', label: 'MR', words: ['mr', 'magic resist', 'magic resistance'] },
  { id: 'pen', label: 'Penetration', words: ['pen', 'penetration', 'lethality', 'armor pen', 'magic pen', 'ap pen'] },
  { id: 'sustain', label: 'Sustain', words: ['sustain', 'lifesteal', 'life steal', 'omnivamp', 'vamp', 'regen'] },
  { id: 'mana', label: 'Mana', words: ['mana'] },
  { id: 'ms', label: 'Move speed', words: ['ms', 'move speed', 'movement', 'movement speed', 'speed'] },
];

export const CLASS_LABEL: Record<string, string> = {
  legendary: 'Legendary', epic: 'Epic', basic: 'Basic', boots: 'Boots', starter: 'Starter', consumable: 'Consumable',
  trinket: 'Trinket', 'champion-specific': 'Champion item', 'support-quest': 'Support quest',
};
export const classLabel = (c: string): string => CLASS_LABEL[c] ?? c.replace(/-/g, ' ').replace(/^./, (x) => x.toUpperCase());

/** Filter buckets for item class (the long tail is folded into "Other"). */
export const CLASS_FILTERS: { id: string; label: string; classes: string[] }[] = [
  { id: 'legendary', label: 'Legendary', classes: ['legendary'] },
  { id: 'epic', label: 'Epic', classes: ['epic'] },
  { id: 'basic', label: 'Basic', classes: ['basic'] },
  { id: 'boots', label: 'Boots', classes: ['boots'] },
  { id: 'starter', label: 'Starter', classes: ['starter'] },
  { id: 'other', label: 'Other', classes: ['consumable', 'trinket', 'champion-specific', 'support-quest'] },
];
/** "legendary" → "legendaries" for sentences such as "median of the legendaries". */
export const classNoun = (c: string): string => ({ legendary: 'legendary item', epic: 'epic item', basic: 'basic item', boots: 'pair of boots', starter: 'starter item', consumable: 'consumable' } as Record<string, string>)[c] ?? classLabel(c).toLowerCase();

export const fmtStatAmount = (stat: string, amount: number): string => {
  const m = statMeta(stat);
  const r = Math.round(amount * 100) / 100;
  return `+${r.toLocaleString('en-US')}${m.unit}`;
};
