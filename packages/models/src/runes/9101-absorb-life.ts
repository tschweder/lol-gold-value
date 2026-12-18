import type { RuneModel } from '../types.ts';

// Absorb Life (9101) - Precision, row 1
//
// Text (data/generated/runes.json):
//   Killing a target heals you for 1–23 (based on level).
//
// Bin values:
//   TooltipMinHeal (constant) value: 1
//   TooltipMaxHeal (constant) value: 23
//   HealAmount (calculation) perLevel: [1, 1.25, 1.5, …, 23], ratios: [], display: "1–23 (based on level)", source: "bin"
//
// End-of-game stats: var1 = Total Healing (healing)

const model: RuneModel = {
  runeId: 9101,
  name: 'Absorb Life',
  reviewedPatch: '16.23.1',
  textHash: '7411a3130345',
  tunables: {
    killsPerFight: { label: 'Kills per fight', default: 0.5, min: 0, max: 5, step: 0.25, unit: 'kills', help: 'Killing blows you land on champions during a fight. 0.5 = a carry who takes the last hit in every other fight.' },
  },
  effects: [
    {
      id: 'heal', label: 'Killing a target heals 1-23', grade: 'B', type: 'heal',
      amount: { base: [1, 1.25, 1.5, 1.75, 2, 3, 4, 5, 6, 7, 9, 11, 13, 15, 17, 19, 21, 23] },
      trigger: { kind: 'oncePerFight', times: { $t: 'killsPerFight' } },
      notes: 'Only champion kills inside the fight are counted. The rune also heals on every minion and monster you kill (lane and jungle sustain), which the champion-fight model does not see: it is worth more in lane than shown.',
      sourceKeys: ['HealAmount', 'TooltipMinHeal', 'TooltipMaxHeal'],
    },
  ],
};

export default model;
