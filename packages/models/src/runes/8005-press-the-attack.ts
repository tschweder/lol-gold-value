import type { RuneModel } from '../types.ts';

// Press the Attack (8005) - Precision, keystone, cooldown 6 s
//
// Text (data/generated/runes.json):
//   Hitting an enemy champion with 3 consecutive basic attacks deals 40–160 bonus adaptive damage (based on level) and amplifies your damage dealt by 8% until you leave combat with champions.
//   3-Hit Cooldown: 6s
//
// Bin values:
//   MinDamage (constant) value: 40
//   MaxDamage (constant) value: 160
//   BonusADRatio (constant) value: 0
//   APRatio (constant) value: 0
//   LethalityRatio (constant) value: 0
//   HitsRequired (constant) value: 3
//   TimeBetweenHits (constant) value: 4
//   AmpPotencyMaxSelf (constant) value: 0.08
//   AmpDuration (constant) value: 5
//   AmpPotencyMaxOthers (constant) value: 0.08
//   AmpPotencyStartSelf (constant) value: 0.08
//   AmpPotencyStartOthers (constant) value: 0.08
//   BonusPercentDamage (constant) value: 0.08
//   OutOfCombatTimer (constant) value: 5
//   Cooldown (constant) value: 6
//   DamageByLevel (calculation) perLevel: [40, 47.058824, 54.117647, …, 160], ratios: [], display: "40–160 (based on level)", source: "derived-linear"
//
// End-of-game stats: var1 = Total Damage (damage); var2 = Bonus Damage (damage)

const model: RuneModel = {
  runeId: 8005,
  name: 'Press the Attack',
  reviewedPatch: '16.23.1',
  textHash: 'ba74e496e7b8',
  tunables: {
    ampUptime: { label: 'Share of the fight with the 8% amplifier', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'The 8% starts with your third consecutive attack and lasts until you leave combat. A marksman lands the third attack about 3 s into a 10 s fight (0.7); a champion who attacks every other second about 5 s in (0.5). 0.6 is between the two.' },
  },
  effects: [
    {
      id: 'proc', label: 'Third consecutive attack: 40-160 adaptive damage', grade: 'B', type: 'damage', damageType: 'adaptive',
      amount: { base: [40, 47.058824, 54.117647, 61.176471, 68.235294, 75.294118, 82.352941, 89.411765, 96.470588, 103.529412, 110.588235, 117.647059, 124.705882, 131.764706, 138.823529, 145.882353, 152.941176, 160] },
      trigger: { kind: 'afterHits', hits: 3, from: 'attacks', cooldown: 6 },
      notes: 'Physical or magic, whichever of bonus AD and AP you have more of. Attacks must follow each other within 4 s (TimeBetweenHits); the model assumes they do. The 40-160 curve is linear by level (MinDamage / MaxDamage; the wiki writes the same line).',
      sourceKeys: ['DamageByLevel', 'MinDamage', 'MaxDamage', 'HitsRequired', 'TimeBetweenHits', 'Cooldown'],
    },
    {
      id: 'amp', label: '8% more damage until you leave combat', grade: 'B', type: 'damageAmp',
      percent: 8, appliesTo: 'all', uptime: { $t: 'ampUptime' },
      activation: { afterHits: 3, from: 'attacks' },
      notes: 'Your own damage only, as the tooltip says. The game files also carry an 8% for "others" (AmpPotencyMaxOthers), a remnant of the older version that amplified your allies\' damage on the target; the current text does not grant it and it is not counted. Ends 5 s after you stop fighting champions (OutOfCombatTimer).',
      sourceKeys: ['BonusPercentDamage', 'AmpPotencyMaxSelf', 'AmpDuration', 'OutOfCombatTimer'],
    },
  ],
  modelNotes: 'The damage calculator fires the proc on the third basic attack and switches the 8% on after it.',
};

export default model;
