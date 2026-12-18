import type { RuneModel } from '../types.ts';

// Health Scaling (5001) - stat shard (flex row)
//
// Text (data/generated/runes.json):
//   +10–180 Health (based on level)
//
// Bin values:
//   StatGainMin (constant) value: 10
//   StatGainMax (constant) value: 180
//   HealthByLevel (calculation) perLevel: [10, 20, 30, …, 180], ratios: [], display: "10–180 (based on level)", source: "derived-linear"

const model: RuneModel = {
  runeId: 5001,
  name: 'Health Scaling',
  reviewedPatch: '16.23.1',
  textHash: '4bdb65ddfa35',
  effects: [
    { id: 'health', label: '+10 to 180 health (based on level)', grade: 'A', type: 'stat', stats: { health: { base: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180] } }, uptime: 1, sourceKeys: ['HealthByLevel', 'StatGainMin', 'StatGainMax'] },
  ],
  modelNotes: 'Linear by level (10 per level), derived from StatGainMin / StatGainMax and confirmed by the wiki.',
};

export default model;
