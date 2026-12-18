import type { RuneModel } from '../types.ts';

// Jack Of All Trades (8316) - Inspiration, row 3
//
// Text (data/generated/runes.json):
//   For each different stat gained from items, gain one Jack stack. Each stack grants you 1 Ability Haste.
//   Gain 8 or 20 bonus Adaptive Force at 5 and 10 stacks, respectively.
//
// Bin values:
//   {1b48f5ea} (constant) value: 8
//   {55d14eea} (constant) value: 20
//   HastePerStack (constant) value: 1
//
// End-of-game stats: var1 = Different stats from items (stacks); var2 = Bonus Adaptive Force (?) (other)

const model: RuneModel = {
  runeId: 8316,
  name: 'Jack Of All Trades',
  reviewedPatch: '16.23.1',
  textHash: '4643a02da4a7',
  tunables: {
    jackStacks: { label: 'Jack stacks compared with the typical build', default: 1, min: 0.5, max: 1.5, step: 0.05, unit: '×', help: 'Stacks by level assume the different stats a typical build has: 3 at level 6 (starter, a basic and an epic item, boots), 6 at level 11 (two legendaries and boots), 8 at level 16 (four legendaries), 9 at 18. Items with many different stats raise it.' },
    jackForceUptime: { label: 'Adaptive force step reached', default: 1, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The 8 adaptive force at 5 stacks is counted from level 9 (where the typical build reaches 5 different stats). 0 if your build has fewer than 5 different stats; the 20 at 10 stacks is not reached by the typical build.' },
  },
  effects: [
    {
      id: 'haste', label: '1 ability haste per different stat from items', grade: 'B', type: 'stat',
      stats: { abilityHaste: { base: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9], scale: { $t: 'jackStacks' } } }, uptime: 1,
      notes: 'The stack count depends on the build, which a single rune line does not see: it follows the holder\'s level through a typical build (help).',
      sourceKeys: ['HastePerStack'],
    },
    {
      id: 'adaptive', label: '8 adaptive force at 5 stacks, 20 at 10', grade: 'B', type: 'stat', stats: {},
      adaptiveForce: { base: [0, 0, 0, 0, 0, 0, 0, 0, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8] }, uptime: { $t: 'jackForceUptime' },
      sourceKeys: ['{1b48f5ea}', '{55d14eea}'],
    },
  ],
};

export default model;
