import type { RuneModel } from '../types.ts';

// Tenacity and Slow Resist (5013) - stat shard (defense row)
//
// Text (data/generated/runes.json):
//   +15% Tenacity and Slow Resist
//
// Bin values:
//   StatGain (constant) value: 15

const model: RuneModel = {
  runeId: 5013,
  name: 'Tenacity and Slow Resist',
  reviewedPatch: '16.23.1',
  textHash: '2db71a0c25c1',
  effects: [
    { id: 'tenacity-slow-resist', label: '+15% tenacity and slow resist', grade: 'A', type: 'stat', stats: { tenacityPercent: 15, slowResistPercent: 15 }, uptime: 1, sourceKeys: ['StatGain'] },
  ],
};

export default model;
