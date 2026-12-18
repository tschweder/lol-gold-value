import type { RuneModel } from '../types.ts';

// Relentless Hunter (8105) - Domination, row 3
//
// Text (data/generated/runes.json):
//   Gain 8 Move Speed out of combat per Bounty Hunter stack. Bounty Hunter stacks are earned the first time you get a takedown on each enemy champion.
//
// Bin values:
//   OOCMS (constant) value: 8
//   StartingOOCMS (constant) value: 0
//
// End-of-game stats: var1 = Move Speed Increase (other); var2 = Total Stacks (stacks)

const model: RuneModel = {
  runeId: 8105,
  name: 'Relentless Hunter',
  reviewedPatch: '16.23.1',
  textHash: '7f40cc1e5248',
  tunables: {
    bountyStacks: { label: 'Bounty Hunter stacks', default: 3, byStage: { early: 1, mid: 3, late: 4, full: 5 }, min: 0, max: 5, step: 1, unit: 'stacks', help: 'One for the first takedown on each enemy champion, five at most, so it follows the game stage: early 1, mid 3, late 4, full build 5. Players in the match fixtures had 3 to 5 by the end of the game.' },
    outOfCombatShare: { label: 'Share of the game spent out of combat', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share of game', help: 'The speed only works out of combat. 0.6 = most of the time between fights, minus lane trades and the seconds after any damage.' },
  },
  effects: [
    {
      id: 'move-speed', label: '8 move speed out of combat per Bounty Hunter stack', grade: 'B', type: 'stat',
      stats: { moveSpeedFlat: 8 }, uptime: { $t: 'outOfCombatShare' }, stacks: { max: 5, average: { $t: 'bountyStacks' } },
      notes: 'Map movement between fights: priced at the full move-speed price × the share of the game it is up (no combat discount, as for Youmuu\'s out-of-combat speed).',
      sourceKeys: ['OOCMS', 'StartingOOCMS'],
    },
    {
      id: 'bounty-stacks', label: 'Bounty Hunter stacks: first takedown on each enemy champion', grade: 'B', type: 'ignored',
      reason: 'Counted inside the stack tunable: the number of different champions you have taken down is game history.',
    },
  ],
};

export default model;
