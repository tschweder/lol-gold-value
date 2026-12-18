import type { RuneModel } from '../types.ts';

// First Strike (8369) - Inspiration, keystone, cooldown 25-15 by level s
//
// Text (data/generated/runes.json):
//   Attacks or abilities against an enemy champion within 0.25s of entering champion combat grant 10 gold and First Strike for 3 seconds, causing you to deal 7% extra damage against champions, and granting 50% (melee) / 35% (ranged) of that damage dealt as gold.
//   Cooldown: 25–15s (based on level)
//
// Bin values:
//   Duration (constant) value: 3
//   DamageAmp (constant) value: 0.07
//   OOCTimer (constant) value: 10
//   GoldProcBonus (constant) value: 10, modes: {"ARAM":15}
//   GoldPercentBonus (constant) value: 0.5, modes: {"ARAM":0.6}
//   GoldPercentBonusRanged (constant) value: 0.35, modes: {"ARAM":0.45}
//   GraceWindow (constant) value: 0.25
//   TooltipOnlyCooldownStartAmount (constant) value: 25
//   TooltipOnlyCooldownEndAmount (constant) value: 15
//   MissileNoiseNumberLimiter (constant) value: 3
//   MissileNoiseRangeLimiter (constant) value: 1500
//   ModesCooldownReduction (constant) value: 1, modes: {"URF":0.6}
//   {b50bc5ec} (constant) value: 0.5, modes: {"ARAM":0.6}
//   {7563bf99} (constant) value: 0.7
//   Cooldown (calculation) perLevel: [25, 24.411765, 23.823529, …, 15], ratios: [], display: "25–15 (based on level)", source: "bin"
//   ChampRange (calculation) perLevel: [1, 1, 1, …, 1], ratios: [], display: "1 (melee) / 2 (ranged)", source: "bin", ranged: {"perLevel":[2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2],"ratios":[]}
//   MeleeItemCalcValue (calculation) perLevel: [0.5, 0.5, 0.5, …, 0.5], ratios: [], percent: true, display: "50%", source: "bin"
//   RangedItemCalcValue (calculation) perLevel: [0.35, 0.35, 0.35, …, 0.35], ratios: [], percent: true, display: "35%", source: "bin"
//   {792cf56b} (calculation) perLevel: [1, 1, 1, …, 1], ratios: [], display: "1", source: "bin"
//   {06387172} (calculation) perLevel: [2, 2, 2, …, 2], ratios: [], display: "2", source: "bin"
//
// End-of-game stats: var1 = Damage Dealt (damage); var2 = Gold Gained (gold)

const model: RuneModel = {
  runeId: 8369,
  name: 'First Strike',
  reviewedPatch: '16.23.1',
  textHash: '63c9827c3c4f',
  tunables: {
    firstStrikeUptime: { label: 'Share of your damage inside First Strike', default: 0.35, min: 0, max: 0.6, step: 0.05, unit: 'share of damage', help: 'The buff lasts 3 s from your opening hit; openers are front-loaded, so it covers more than 3 ÷ 10 of a fight\'s damage when you start it. Ready in about 80% of fights (25 s cooldown at level 1, 15 s at 18) and lost if an enemy hits you first: 0.35.' },
    firstStrikeGold: { label: 'First Strike gold per minute', default: 25, min: 0, max: 80, step: 5, unit: 'g per minute', help: '10 gold per proc plus 50% (melee) / 35% (ranged) of the bonus damage. Trading in lane and opening fights, about one proc of 25 to 40 gold per minute.' },
  },
  effects: [
    {
      id: 'amp', label: 'For 3 s after opening on a champion: 7% extra damage', grade: 'B', type: 'damageAmp',
      percent: 7, appliesTo: 'all', uptime: { $t: 'firstStrikeUptime' },
      activation: { afterHits: 1, from: 'attacksOrAbilities', includesTrigger: true }, duration: 3,
      notes: 'The wiki calls the extra damage 7% bonus TRUE damage of the post-mitigation damage; as a 7% amplifier of damage after mitigation it is the same number. Damage calculator: on from the first hit, that hit included, for 3 s of the combo clock.',
      sourceKeys: ['DamageAmp', 'Duration', 'GraceWindow', 'Cooldown'],
    },
    {
      id: 'gold', label: '10 gold per proc + 50% (melee) / 35% (ranged) of the extra damage as gold', grade: 'B', type: 'gold',
      perMinute: { $t: 'firstStrikeGold' },
      notes: 'Gold over the 15 minutes the scenario counts income.',
      sourceKeys: ['GoldProcBonus', 'GoldPercentBonus', 'GoldPercentBonusRanged'],
    },
  ],
};

export default model;
