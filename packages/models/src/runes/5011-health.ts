import type { RuneModel } from '../types.ts';

// Health (5011) - stat shard (defense row)
//
// Text (data/generated/runes.json):
//   +65 Health
//
// Bin values:
//   StatGain (constant) value: 65

const model: RuneModel = {
  runeId: 5011,
  name: 'Health',
  reviewedPatch: '16.23.1',
  textHash: '6793f31c0261',
  effects: [
    { id: 'health', label: '+65 health', grade: 'A', type: 'stat', stats: { health: 65 }, uptime: 1, sourceKeys: ['StatGain'] },
  ],
};

export default model;
