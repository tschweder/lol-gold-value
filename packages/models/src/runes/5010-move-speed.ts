import type { RuneModel } from '../types.ts';

// Move Speed (5010) - stat shard (flex row)
//
// Text (data/generated/runes.json):
//   +2.5% Move Speed
//
// Bin values:
//   StatGain1 (constant) value: 2.5

const model: RuneModel = {
  runeId: 5010,
  name: 'Move Speed',
  reviewedPatch: '16.23.1',
  textHash: 'e552d27d3a17',
  effects: [
    { id: 'move-speed', label: '+2.5% move speed', grade: 'A', type: 'stat', stats: { moveSpeedPercent: 2.5 }, uptime: 1, sourceKeys: ['StatGain1'] },
  ],
};

export default model;
