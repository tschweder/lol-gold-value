import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Jak'Sho, The Protean (6665) - legendary, 3200 g
// Stats: health 350, armor 45, magicResist 45
//
// Passive texts and bin values (data/research/sr-items.json):
//   6665#0 Voidborn Resilience: After 5 seconds of champion combat, increase your bonus Armor and Magic Resist by 30% until end of combat.
//       MaxStacks (constant) value: 5
//       BonusResistPercentage (constant) value: 30, raw: 0.3, displayMultiplier: 100

const model: ItemModel = {
  itemId: 6665,
  name: "Jak'Sho, The Protean",
  reviewedPatch: '16.23.1',
  textHash: '3cbcb7f28bec',
  tunables: {
    resilienceAverage: { label: 'Average bonus resistances from Voidborn Resilience', default: 15, min: 0, max: 30, step: 1, unit: '%', help: '30% × the share of the fight after the first 5 s of champion combat. A 10 s fight: 15%. A 20 s fight: 22%. Short trades and burst: 0.' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '6665#0', name: 'Voidborn Resilience', kind: 'passive',
      effects: [
        {
          id: 'armor-amp', label: '+30% bonus armor after 5 s of combat', grade: 'B', type: 'statAmp', stat: 'armor', percent: { $t: 'resilienceAverage' }, scope: 'bonus',
          notes: 'Nothing is granted during the first 5 s; the tunable is the time-averaged bonus. Bonus armor includes the item\'s own 45.',
          sourceKeys: ['BonusResistPercentage', 'MaxStacks'],
        },
        {
          id: 'mr-amp', label: '+30% bonus magic resist after 5 s of combat', grade: 'B', type: 'statAmp', stat: 'magicResist', percent: { $t: 'resilienceAverage' }, scope: 'bonus',
          notes: 'Same timing as the armor part. Bonus magic resist includes the item\'s own 45.',
          sourceKeys: ['BonusResistPercentage', 'MaxStacks'],
        },
      ],
    },
  ],
  modelNotes: 'The model\'s fight is 10 s, which is the worst reasonable case for this passive (half the fight without it); raise the tunable for long team fights.',
};

export default model;
