import type { RuneModel } from '../types.ts';

// Grisly Mementos (8140) - Domination, row 2
//
// Text (data/generated/runes.json):
//   Collect 1 memento on champion takedowns, up to 18 total.
//   Gain 6 Trinket Haste for each collected. In game modes where vision Trinkets do not exist, instead gain 3 Summoner Spell Haste.
//
// Bin values:
//   TrinketAH (constant) value: 6
//   StacksPerTakedown (constant) value: 1
//   SummonerAH (constant) value: 3
//   MaxStacks (constant) value: 18
//
// End-of-game stats: var1 = Mementos Collected (stacks)

const model: RuneModel = {
  runeId: 8140,
  name: 'Grisly Mementos',
  reviewedPatch: '16.23.1',
  textHash: 'de0ceb053e46',
  tunables: {
    visionGold: { label: 'Value of the extra trinket wards', default: 50, byStage: { early: 15, mid: 50, late: 100, full: 130 }, min: 0, max: 200, step: 5, unit: 'g', help: 'Judgment call. About five mementos at the mid-game presets = 30 trinket haste = 30% more trinket charges: about 1.8 more Stealth Wards over 15 minutes at 30 g each. By stage: early 15 (one or two mementos), mid 50, late 100 (ten), full build 130 (twelve).' },
  },
  effects: [
    {
      id: 'trinket-haste', label: '6 trinket haste per memento (1 per champion takedown, up to 18)', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'visionGold' },
      rationale: 'There is no stat for trinket haste, so this is priced through the wards it adds. The Stealth Ward trinket places about 6 wards in 15 minutes (its own model: a charge every 210 s early, 90 s late) at 30 g each (vision convention). Haste H gives H% more charges per minute; with about five takedowns by mid game, 30 haste → 6 × 0.3 = 1.8 extra wards ≈ 54 g, rounded to 50 g. Early (one or two mementos) it is worth about 15 g; late, with ten or more, about 100 g.',
      sourceKeys: ['TrinketAH', 'StacksPerTakedown', 'MaxStacks'],
    },
    {
      id: 'summoner-haste', label: 'Summoner spell haste instead in modes without trinkets', grade: 'C', type: 'ignored',
      reason: 'Not Summoner\'s Rift: the 3 summoner spell haste per memento applies only in modes without vision trinkets.',
    },
  ],
};

export default model;
