import type { RuneModel } from '../types.ts';

// Time Warp Tonic (8352) - Inspiration, row 2, cooldown 20 s
//
// Text (data/generated/runes.json):
//   Consuming a potion grants 40% of its health restoration immediately.
//
// Bin values:
//   BonusMS (constant) value: 0
//   RestorationPercentage (constant) value: 0.4
//   Cooldown (constant) value: 20
//
// End-of-game stats: var2 = Instant health restored (healing)

const model: RuneModel = {
  runeId: 8352,
  name: 'Time Warp Tonic',
  reviewedPatch: '16.23.1',
  textHash: '00f4ed13c122',
  tunables: {
    tonicGold: { label: 'Value of the extra potion healing', default: 80, min: 0, max: 300, step: 10, unit: 'g', help: 'Judgment call; see the rationale.' },
  },
  effects: [
    {
      id: 'potions', label: 'Potions restore 40% of their healing at once', grade: 'C', type: 'utility', kind: 'other', estimateGold: { $t: 'tonicGold' },
      rationale: 'Priced at the Health Potion\'s own rate (50 g for 120 health = 0.42 g per health). The wiki reads it as an extra heal of 40% of the potion (48 health on a Health Potion, 40 per Refillable charge); about four potions in a game: 190 health ≈ 80 g. If the tooltip means the same healing delivered sooner, the value is the timing alone and lower.',
      sourceKeys: ['RestorationPercentage'],
    },
  ],
  modelNotes: 'Tooltip ("grants 40% of its health restoration immediately") and wiki ("additionally heal 40% of its total health restoration") disagree on whether the healing is extra; the wiki reading is used. The bin\'s BonusMS 0 and Cooldown 20 are not in the tooltip.',
};

export default model;
