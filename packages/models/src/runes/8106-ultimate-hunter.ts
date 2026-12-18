import type { RuneModel } from '../types.ts';

// Ultimate Hunter (8106) - Domination, row 3
//
// Text (data/generated/runes.json):
//   Your ultimate gains 6 Ability Haste, plus an additional 5 Ability Haste per Bounty Hunter stack. Bounty Hunter stacks are earned the first time you get a takedown on each enemy champion.
//
// Bin values:
//   AdditionalUltAH (constant) value: 5
//   StartingUltAH (constant) value: 6
//
// End-of-game stats: var1 = Total Stacks (stacks); var2 = Ultimate Haste (other)

const model: RuneModel = {
  runeId: 8106,
  name: 'Ultimate Hunter',
  reviewedPatch: '16.23.1',
  textHash: '912199609286',
  tunables: {
    bountyStacks: { label: 'Bounty Hunter stacks', default: 3, byStage: { early: 1, mid: 3, late: 4, full: 5 }, min: 0, max: 5, step: 1, unit: 'stacks', help: 'One for the first takedown on each enemy champion, five at most, so it follows the game stage: early 1, mid 3, late 4, full build 5. A player in the match fixtures had 5 stacks (31 ultimate haste).' },
  },
  effects: [
    { id: 'base', label: '6 ultimate haste', grade: 'A', type: 'stat', stats: { ultimateHaste: 6 }, uptime: 1, sourceKeys: ['StartingUltAH'] },
    {
      id: 'stacks', label: '+5 ultimate haste per Bounty Hunter stack', grade: 'B', type: 'stat',
      stats: { ultimateHaste: 5 }, uptime: 1, stacks: { max: 5, average: { $t: 'bountyStacks' } },
      sourceKeys: ['AdditionalUltAH'],
    },
    {
      id: 'bounty-stacks', label: 'Bounty Hunter stacks: first takedown on each enemy champion', grade: 'B', type: 'ignored',
      reason: 'Counted inside the stack tunable: the number of different champions you have taken down is game history.',
    },
  ],
};

export default model;
