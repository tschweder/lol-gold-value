import type { RuneModel } from '../types.ts';

// Ability Haste (5007) - stat shard (offense row)
//
// Text (data/generated/runes.json):
//   +8 Ability Haste
//
// Bin values:
//   HasteGain (constant) value: 8

const model: RuneModel = {
  runeId: 5007,
  name: 'Ability Haste',
  reviewedPatch: '16.23.1',
  textHash: '278edb6e9e59',
  effects: [
    { id: 'ability-haste', label: '+8 ability haste', grade: 'A', type: 'stat', stats: { abilityHaste: 8 }, uptime: 1, sourceKeys: ['HasteGain'] },
  ],
};

export default model;
