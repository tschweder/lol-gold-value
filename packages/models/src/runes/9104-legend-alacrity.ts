import type { RuneModel } from '../types.ts';

// Legend: Alacrity (9104) - Precision, row 2
//
// Text (data/generated/runes.json):
//   Gain 3% attack speed plus an additional 1.5% for every Legend stack (max 10 stacks).
//   Earn progress toward Legend stacks for every champion takedown, epic monster takedown, large monster kill, and minion kill.
//
// Bin values:
//   AttackSpeedPerStack (constant) value: 0.015
//   AttackSpeedBase (constant) value: 0.03
//   MaxLegendStacks (constant) value: 10
//   {3e1fdd4a} (constant) value: 100
//   {8fb410e2} (constant) value: 100
//   {f6570baa} (constant) value: 100
//   LargeMonsterKillValue (constant) value: 25
//   MinionKillValue (constant) value: 4
//
// End-of-game stats: var1 = Time completed (minutes) (time); var2 = Time completed (seconds part) (time)

const model: RuneModel = {
  runeId: 9104,
  name: 'Legend: Alacrity',
  reviewedPatch: '16.23.1',
  textHash: '3528955337f9',
  tunables: {
    legendStacks: { label: 'Legend stacks', default: 9, byStage: { early: 4, mid: 9, late: 10, full: 10 }, min: 0, max: 10, step: 1, unit: 'stacks', help: 'Stacks come from takedowns, epic and large monsters and minions, so they follow the game stage: early presets (level 6, about minute 7) 4, mid (level 11, about minute 17) 9, late and full 10. Players in the match fixtures completed the 10 stacks at 11:30 and 18:20.' },
  },
  effects: [
    { id: 'base', label: '3% attack speed', grade: 'A', type: 'stat', stats: { attackSpeedPercent: 3 }, uptime: 1, sourceKeys: ['AttackSpeedBase'] },
    {
      id: 'stacks', label: '+1.5% attack speed per Legend stack (max 10)', grade: 'B', type: 'stat',
      stats: { attackSpeedPercent: 1.5 }, uptime: 1, stacks: { max: 10, average: { $t: 'legendStacks' } },
      sourceKeys: ['AttackSpeedPerStack', 'MaxLegendStacks'],
    },
    {
      id: 'progress', label: 'Stack progress from takedowns, monsters and minions', grade: 'B', type: 'ignored',
      reason: 'Counted inside the stack tunable: how fast stacks come is game history, not something a fight decides.',
    },
  ],
};

export default model;
