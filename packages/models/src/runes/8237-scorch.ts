import type { RuneModel } from '../types.ts';

// Scorch (8237) - Sorcery, row 3
//
// Text (data/generated/runes.json):
//   Your next damaging ability hit sets champions on fire dealing 20–40 (based on level) bonus magic damage after 1s.
//   Cooldown: 10s
//
// Bin values:
//   BurnlockoutDuration (constant) value: 10
//   Damage (constant) value: 20
//   DamageMax (constant) value: 40
//   DotDuration (constant) value: 1
//   OOCTimer (constant) value: 0
//   {89367404} (constant) value: 0.1
//   DamageCalc (calculation) perLevel: [20, 21.176471, 22.352941, …, 40], ratios: [], display: "20–40 (based on level)", source: "bin"
//
// End-of-game stats: var1 = Total Bonus Damage (damage)

const model: RuneModel = {
  runeId: 8237,
  name: 'Scorch',
  reviewedPatch: '16.23.1',
  textHash: 'c9652a17874c',
  effects: [
    {
      id: 'burn', label: 'Next damaging ability hit: 20–40 magic damage after 1 s, every 10 s', grade: 'B', type: 'damage', damageType: 'magic',
      amount: { base: [20, 21.176471, 22.352941, 23.529412, 24.705882, 25.882353, 27.058824, 28.235294, 29.411765, 30.588235, 31.764706, 32.941176, 34.117647, 35.294118, 36.470588, 37.647059, 38.823529, 40] },
      trigger: { kind: 'onAbilityHit', cooldown: 10 },
      notes: 'One champion per proc.',
      sourceKeys: ['DamageCalc', 'Damage', 'DamageMax', 'DotDuration', 'BurnlockoutDuration'],
    },
  ],
  modelNotes: 'An unnamed bin constant (0.1) appears neither in the tooltip nor on the wiki and is not used.',
};

export default model;
