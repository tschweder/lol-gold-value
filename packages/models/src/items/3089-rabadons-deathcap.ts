import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Rabadon's Deathcap (3089) - legendary, 3500 g
// Stats: abilityPower 130
//
// Passive texts and bin values (data/research/sr-items.json):
//   3089#0 Magical Opus: Increases your total Ability Power by 30%.
//       APAmp (constant) value: 30, raw: 0.3, displayMultiplier: 100

const model: ItemModel = {
  itemId: 3089,
  name: "Rabadon's Deathcap",
  reviewedPatch: '16.23.1',
  textHash: '24527fd43b9d',
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '3089#0', name: 'Magical Opus', kind: 'passive',
      effects: [
        { id: 'ap-amp', label: '+30% total ability power', grade: 'A', type: 'statAmp', stat: 'abilityPower', percent: 30, scope: 'total', sourceKeys: ['APAmp'],
          notes: 'Counts the item\'s own 130 AP plus everything else on the stat sheet, so it grows with the build.' },
      ],
    },
  ],
};

export default model;
