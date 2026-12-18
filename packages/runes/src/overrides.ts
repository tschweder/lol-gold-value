// Hand tables for the rune generator. Every value written here is BUILT from bin constants / calculations of the same rune
// (no typed numbers): the tables only say which bin value fills a tooltip slot the game fills at run time (@fN@).
import type { RuneValue, EndOfGameStat } from './types.ts';

type Vals = RuneValue[];
const c = (vals: Vals, key: string): number => { const v = vals.find((x) => x.key === key); if (!v || v.kind !== 'constant') throw new Error(`constant ${key} missing`); return v.value; };
const d = (vals: Vals, key: string): string => { const v = vals.find((x) => x.key === key); if (!v || v.kind !== 'calculation') throw new Error(`calculation ${key} missing`); return v.display; };
const n = (x: number) => String(Math.round(x * 100) / 100);

/** Level curves the tooltip shows from two constants ("40–160 (based on level)"); the perk script does the interpolation. */
export const DERIVED: Record<number, { key: string; min: string; max: string; curve: 'derived-linear' | 'derived-stat-progression'; scale?: number; percent?: boolean }[]> = {
  5001: [{ key: 'HealthByLevel', min: 'StatGainMin', max: 'StatGainMax', curve: 'derived-linear' }],
  8005: [{ key: 'DamageByLevel', min: 'MinDamage', max: 'MaxDamage', curve: 'derived-linear' }],
  8010: [{ key: 'AdaptivePerStackByLevel', min: 'MinAdaptivePerStack', max: 'MaxAdaptivePerStack', curve: 'derived-linear' }],
  8401: [{ key: 'DamageByLevel', min: 'ProcBaseMin', max: 'ProcBaseMax', curve: 'derived-linear' }],
};

/** @fN@ slots that carry an effect number (not a live counter), per "<runeId>:<token>". */
export const TOKENS: Record<string, string | ((v: Vals) => string)> = {
  '5001:f1': (v) => d(v, 'HealthByLevel').replace(' (based on level)', ''),
  '8005:f4': (v) => d(v, 'DamageByLevel').replace(' (based on level)', ''),
  '8242:f1': (v) => (c(v, 'ResistMin') === c(v, 'ResistMax') ? n(c(v, 'ResistMin')) : `${n(c(v, 'ResistMin'))}–${n(c(v, 'ResistMax'))}`),
  '8401:f4': (v) => d(v, 'DamageByLevel').replace(' (based on level)', ' (based on level)'),
  '8401:f2': (v) => `${n(c(v, 'BonusHealthRatio'))}% bonus health`,
  // Unsealed Spellbook: the initial swap cooldown is ShardRechargeMinutes in seconds
  '8360:f3': (v) => n(c(v, 'ShardRechargeMinutes') * 60),
};

/** Includes whose game version depends on a run-time value, replaced by a text that holds for every champion. */
export const INCLUDES: Record<string, string> = {
  // Adaptive Force shard: the game shows the AD or the AP form; both from the bin (StatGain1 = AD form, StatGain2 = AP form)
  '5008:perk_tooltip_dynamic_statmodadaptive_@f1@': '+@StatGain2@ Adaptive Force (+@StatGain1@ Attack Damage or +@StatGain2@ Ability Power)',
  '8010:perk_substring_conqueroradaptive_@f4@': '@AdaptivePerStackByLevel@ Adaptive Force',
  '8128:perk_substring_darkharvestadaptive_@f2@': '@TotalDamage@ (+@DamagePerSoulEssence@ per soul) adaptive damage',
  '8401:perk_substring_shieldbashadaptive_@f5@': 'adaptive damage',
  // melee / ranged split used by First Strike and Hail of Blades
  '*:item_melee_ranged_split': '@MeleeItemCalcValue@ (melee) / @RangedItemCalcValue@ (ranged)',
};

/** End-of-game stats whose description needs reading by hand (several vars in one line, or a client string that is wrong). */
export const EOG: Record<number, EndOfGameStat[]> = {
  8008: [
    { var: 1, label: 'Max Attack Speed Uptime (minutes?)', meaning: 'other', note: 'the client line reads "Max Attack Speed Uptime: var1:var2 / Damage Dealt: var2" (var2 used twice, a client string bug); fixtures (16.16): (489, 507) Zeri and (164, 164) Draven — var1 is not a minute count; unverified' },
    { var: 2, label: 'Damage Dealt', meaning: 'damage', note: 'unverified: see var1' },
  ],
  8232: [{ var: 1, label: 'Total time active (minutes)', meaning: 'time' }, { var: 2, label: 'Total time active (seconds part)', meaning: 'time', note: 'time = var1:var2 (m:s)' }],
  8233: [{ var: 1, label: 'Total time active (minutes)', meaning: 'time' }, { var: 2, label: 'Total time active (seconds part)', meaning: 'time', note: 'time = var1:var2 (m:s); fixtures: (22, 10) twice in a 34-minute game' }],
  9103: [{ var: 1, label: 'Time completed (minutes)', meaning: 'time' }, { var: 2, label: 'Time completed (seconds part)', meaning: 'time', note: 'game time at which the last Legend stack was earned, var1:var2 (m:s); 0:0 = not completed (fixtures: (18, 40), (0, 0))' }],
  9104: [{ var: 1, label: 'Time completed (minutes)', meaning: 'time' }, { var: 2, label: 'Time completed (seconds part)', meaning: 'time', note: 'game time at which the last Legend stack was earned, var1:var2 (m:s); 0:0 = not completed (fixtures: (11, 30), (0, 0))' }],
  9105: [{ var: 1, label: 'Time completed (minutes)', meaning: 'time' }, { var: 2, label: 'Time completed (seconds part)', meaning: 'time', note: 'game time at which the last Legend stack was earned, var1:var2 (m:s); 0:0 = not completed (fixtures: (11, 30), (18, 20))' }],
  8304: [{ var: 1, label: 'Boots arrival time (minutes)', meaning: 'time' }, { var: 2, label: 'Boots arrival time (tens of seconds)', meaning: 'time' }, { var: 3, label: 'Boots arrival time (seconds)', meaning: 'time', note: 'time = var1:var2var3 — var2 and var3 are the two DIGITS of the seconds (fixtures: (9, 4, 5) = 9:45, (12, 0, 0) = 12:00)' }],
  8429: [{ var: 1, label: 'Percent of game active', meaning: 'other' }, { var: 2, label: 'Total Bonus Armor', meaning: 'other' }, { var: 3, label: 'Total Bonus Magic Resist', meaning: 'other' }],
  8316: [{ var: 1, label: 'Different stats from items', meaning: 'stacks' }, { var: 2, label: 'Bonus Adaptive Force (?)', meaning: 'other', note: 'client line "Bonus stats gained: var1 - var2"; fixtures (7, 10), (6, 8): var2 is not the 8 / 20 Adaptive Force step alone; unverified' }],
  8224: [{ var: 1, label: 'Ultimate cooldown reduced (seconds)', meaning: 'time' }, { var: 2, label: 'Bonus ultimate damage / healing / shielding to champions', meaning: 'other', note: 'damage, healing and shielding together: not usable as damage alone' }],
  8275: [{ var: 1, label: 'Times activated', meaning: 'stacks' }],
  8306: [{ var: 1, label: 'Times Hexflashed', meaning: 'stacks' }],
  8351: [{ var: 1, label: 'Duration enemy champions slowed (seconds)', meaning: 'time' }, { var: 2, label: 'Damage Reduced', meaning: 'mitigated', note: 'damage the frozen zones prevented against allies' }],
  8451: [{ var: 1, label: 'Total Bonus Max Health', meaning: 'other' }],
  8105: [{ var: 1, label: 'Move Speed Increase', meaning: 'other', note: 'fixtures: (32, 4) = 4 stacks x 8 move speed' }, { var: 2, label: 'Total Stacks', meaning: 'stacks' }],
  8106: [{ var: 1, label: 'Total Stacks', meaning: 'stacks' }, { var: 2, label: 'Ultimate Haste', meaning: 'other', note: 'fixtures: (5, 31) = 6 + 5 x 5' }],
  8135: [{ var: 1, label: 'Gold Collected', meaning: 'gold', note: 'fixture: (210, 3) = 50 + 70 + 90' }, { var: 2, label: 'Total Stacks', meaning: 'stacks' }],
  8005: [{ var: 1, label: 'Total Damage', meaning: 'damage' }, { var: 2, label: 'Bonus Damage', meaning: 'damage', note: 'fixtures (16.16): var1 = var2 for both players (2018 / 2018, 4133 / 4133): count one of them, not both' }],
  8345: [{ var: 1, label: 'Biscuits Received', meaning: 'stacks' }, { var: 3, label: 'Total Healing', meaning: 'healing', note: 'var2 is not used (0 in every fixture)' }],
  8352: [{ var: 2, label: 'Instant health restored', meaning: 'healing', note: 'var1 is not used' }],
};
/** Cooldown corrections (null = the rune has no cooldown although a constant looks like one). */
export const COOLDOWN: Record<number, number | number[] | null> = {};

/** Literal text corrections after rendering, [from, to] (each must apply). */
export const TEXT_FIXES: Record<number, [string, string][]> = {
  // the shared melee / ranged include gives bare numbers and the tooltip appends "%" once
  9923: [['90 (melee) / 60 (ranged)% Attack Speed', '90% (melee) / 60% (ranged) Attack Speed']],
  // a live counter whose number the token table fills with the starting value: not effect text
  8360: [['\n\nCurrent Swap Cooldown: 270 seconds', '']],
};
/** Text from this point on is a live list (claimed bounties per enemy) and is left out. */
export const CUT: Record<number, RegExp> = { 8105: /No Claimable Bounties/, 8106: /No Claimable Bounties/, 8135: /No Claimable Bounties/ };
