import type { RuneModel } from '../types.ts';

// Treasure Hunter (8135) - Domination, row 3
//
// Text (data/generated/runes.json):
//   Gain an additional 50 gold the next time you collect a Bounty Hunter stack. Increase the gold gained by 20 gold for each Bounty Hunter stack, up to 130 gold.
//   Bounty Hunter stacks are earned the first time you get a takedown on each enemy champion.
//
// Bin values:
//   BaseGoldAmount (constant) value: 50
//   GoldGrowth (constant) value: 20
//   TOOLTIPMaxGoldAmount (constant) value: 130
//
// End-of-game stats: var1 = Gold Collected (gold); var2 = Total Stacks (stacks)

const model: RuneModel = {
  runeId: 8135,
  name: 'Treasure Hunter',
  reviewedPatch: '16.23.1',
  textHash: 'da559ae35ecd',
  tunables: {
    bountyGold: { label: 'Gold collected from Treasure Hunter', default: 210, byStage: { early: 50, mid: 210, late: 320, full: 450 }, min: 0, max: 450, step: 10, unit: 'g', help: 'One Bounty Hunter stack for the first takedown on each enemy champion (five at most): 50, 70, 90, 110, 130 gold. By stage: early 50 (one stack), mid 210 (three), late 320 (four), full build 450 (all five). A player in the match fixtures had 210 from three stacks.' },
  },
  effects: [
    {
      id: 'gold', label: '50 gold on your next Bounty Hunter stack, +20 per stack, up to 130', grade: 'A', type: 'gold', flat: { $t: 'bountyGold' },
      notes: 'Counted 1:1 as gold. The tunable is the gold you actually collect, from your Bounty Hunter stacks so far.',
      sourceKeys: ['BaseGoldAmount', 'GoldGrowth', 'TOOLTIPMaxGoldAmount'],
    },
    {
      id: 'bounty-stacks', label: 'Bounty Hunter stacks: first takedown on each enemy champion', grade: 'B', type: 'ignored',
      reason: 'Counted inside the gold tunable: the number of different champions you have taken down is game history.',
    },
  ],
};

export default model;
