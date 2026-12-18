import type { RuneModel } from '../types.ts';

// Legend: Bloodline (9103) - Precision, row 2
//
// Text (data/generated/runes.json):
//   Gain 0.45% Life Steal for every Legend stack (max 15 stacks). At maximum Legend stacks, gain 85 max health.
//   Earn progress toward Legend stacks for every champion takedown, epic monster takedown, large monster kill, and minion kill.
//
// Bin values:
//   LifeStealPerStack (constant) value: 0.45
//   LifeStealBase (constant) value: 0
//   MaxLegendStacks (constant) value: 15
//   {3e1fdd4a} (constant) value: 100
//   {8fb410e2} (constant) value: 100
//   {f6570baa} (constant) value: 100
//   LargeMonsterKillValue (constant) value: 25
//   MinionKillValue (constant) value: 4
//   BonusHealth (constant) value: 85
//
// End-of-game stats: var1 = Time completed (minutes) (time); var2 = Time completed (seconds part) (time)

const model: RuneModel = {
  runeId: 9103,
  name: 'Legend: Bloodline',
  reviewedPatch: '16.23.1',
  textHash: '912f60dcb812',
  tunables: {
    legendStacks: { label: 'Legend stacks', default: 12, byStage: { early: 4, mid: 12, late: 15, full: 15 }, min: 0, max: 15, step: 1, unit: 'stacks', help: 'Stacks come from takedowns, epic and large monsters and minions; Bloodline needs 15. By stage: early presets (level 6) 4, mid (level 11, about minute 17) 12, late and full 15. A player in the match fixtures completed it at 18:40, another never did.' },
    completedShare: { label: 'Chance Bloodline is complete', default: 0.3, byStage: { early: 0, mid: 0.3, late: 0.9, full: 1 }, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The 85 health only comes at 15 stacks: 0 early, 0.3 at the mid-game presets (completion usually comes around minute 18-20 or later), 0.9 late, 1 with a full build.' },
  },
  effects: [
    {
      id: 'life-steal', label: '0.45% life steal per Legend stack (max 15)', grade: 'B', type: 'stat',
      stats: { lifeStealPercent: 0.45 }, uptime: 1, stacks: { max: 15, average: { $t: 'legendStacks' } },
      sourceKeys: ['LifeStealPerStack', 'LifeStealBase', 'MaxLegendStacks'],
    },
    {
      id: 'health', label: '85 max health at 15 stacks', grade: 'B', type: 'stat',
      stats: { health: 85 }, uptime: { $t: 'completedShare' },
      sourceKeys: ['BonusHealth'],
    },
    {
      id: 'progress', label: 'Stack progress from takedowns, monsters and minions', grade: 'B', type: 'ignored',
      reason: 'Counted inside the stack tunables: how fast stacks come is game history, not something a fight decides.',
    },
  ],
};

export default model;
