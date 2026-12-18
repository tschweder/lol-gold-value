import type { RuneModel } from '../types.ts';

// Waterwalking (8232) - Sorcery, row 3
//
// Text (data/generated/runes.json):
//   While in the river, gain 10 Move Speed and 13–30 (based on level) Adaptive Force.
//
// Bin values:
//   MovementSpeed (constant) value: 10
//   {6f2f0d30} (constant) value: 1
//   MinAdaptive (constant) value: 13
//   MaxAdaptive (constant) value: 30
//   AdaptiveForceCalc (calculation) perLevel: [13, 14, 15, …, 30], ratios: [], display: "13–30 (based on level)", source: "bin"
//
// End-of-game stats: var1 = Total time active (minutes) (time); var2 = Total time active (seconds part) (time)

const model: RuneModel = {
  runeId: 8232,
  name: 'Waterwalking',
  reviewedPatch: '16.23.1',
  textHash: 'd9f865d0a584',
  tunables: {
    riverFightShare: { label: 'Fight time spent in the river', default: 0.2, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of your fighting done in the river: skirmishes at Scuttle Crab, dragon and baron pits. Junglers and roaming supports fight there often.' },
    riverTimeShare: { label: 'Game time spent in the river', default: 0.15, min: 0, max: 1, step: 0.05, unit: 'share of time', help: 'Share of the game you walk through the river (ganks, roams, objectives).' },
  },
  effects: [
    {
      id: 'adaptive', label: '13–30 adaptive force while in the river', grade: 'B', type: 'stat', stats: {},
      adaptiveForce: { base: [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30] },
      uptime: { $t: 'riverFightShare' },
      sourceKeys: ['AdaptiveForceCalc', 'MinAdaptive', 'MaxAdaptive'],
    },
    {
      id: 'speed', label: '10 move speed while in the river', grade: 'B', type: 'stat', stats: { moveSpeedFlat: 10 }, uptime: { $t: 'riverTimeShare' },
      notes: 'Permanent while the condition holds, so priced at the full move speed price × the share of the game spent in the river.',
      sourceKeys: ['MovementSpeed'],
    },
  ],
};

export default model;
