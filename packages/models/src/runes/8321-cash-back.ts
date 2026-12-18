import type { RuneModel } from '../types.ts';

// Cash Back (8321) - Inspiration, row 1
//
// Text (data/generated/runes.json):
//   Get 7.5% Gold back when you purchase Legendary Items.
//
// Bin values:
//   {d856a8af} (constant) value: 0
//   GoldLowerBoundPerMinute (constant) value: 8
//   {c0de5a7f} (constant) value: 8
//   DebtAccumulationStartsAtMinute (constant) value: 2
//   {7957e8a3} (constant) value: 20
//   {8d08b1b5} (constant) value: 0
//   ExcessCostPenaltyFlat (constant) value: 50
//   GoldLowerBoundInitial (constant) value: 100
//   {fa03b4f1} (constant) value: 150
//   {ebbc116e} (constant) value: -150
//   PercentRefund (constant) value: 0.075
//
// End-of-game stats: var1 = Gold Gained (gold)

const model: RuneModel = {
  runeId: 8321,
  name: 'Cash Back',
  reviewedPatch: '16.23.1',
  textHash: '4248495fcab9',
  tunables: {
    cashBackGold: { label: 'Gold refunded', default: 450, min: 0, max: 1200, step: 25, unit: 'g', help: '7.5% of the legendary items bought. Two legendaries (about 6000 g) in the 15 minutes the scenario counts income = 450 g; a full build over a whole game ≈ 1200 g.' },
  },
  effects: [
    {
      id: 'refund', label: '7.5% of the gold back on legendary items', grade: 'B', type: 'gold', flat: { $t: 'cashBackGold' },
      notes: 'Plain income; the amount depends on how many legendaries you buy while it counts (tunable).',
      sourceKeys: ['PercentRefund'],
    },
  ],
  modelNotes: 'The other bin constants (gold lower bounds, debt accumulation, excess cost penalty) appear neither in the tooltip nor on the wiki; they look like internal bookkeeping and are not used.',
};

export default model;
