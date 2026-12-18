import type { RuneModel } from '../types.ts';

// Adaptive Force (5008) - stat shard (offense row)
//
// Text (data/generated/runes.json):
//   +9 Adaptive Force (+5.4 Attack Damage or +9 Ability Power)
//
// Bin values:
//   StatGain2 (constant) value: 9
//   StatGain1 (constant) value: 5.4

const model: RuneModel = {
  runeId: 5008,
  name: 'Adaptive Force',
  reviewedPatch: '16.23.1',
  textHash: '457cd1641d4f',
  effects: [
    { id: 'adaptive', label: '+9 adaptive force (5.4 attack damage or 9 ability power)', grade: 'A', type: 'stat', stats: {}, adaptiveForce: 9, uptime: 1, sourceKeys: ['StatGain2', 'StatGain1'] },
  ],
  modelNotes: 'StatGain1 (5.4 AD) and StatGain2 (9 AP) are the two forms of the same 9 adaptive force; the engine picks one by the holder\'s bonus AD and AP.',
};

export default model;
