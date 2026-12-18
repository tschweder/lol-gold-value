import type { RuneModel } from '../types.ts';

// Attack Speed (5005) - stat shard (offense row)
//
// Text (data/generated/runes.json):
//   +10% Attack Speed
//
// Bin values:
//   StatGain (constant) value: 10

const model: RuneModel = {
  runeId: 5005,
  name: 'Attack Speed',
  reviewedPatch: '16.23.1',
  textHash: '67c3969be714',
  effects: [
    { id: 'attack-speed', label: '+10% attack speed', grade: 'A', type: 'stat', stats: { attackSpeedPercent: 10 }, uptime: 1, sourceKeys: ['StatGain'] },
  ],
};

export default model;
