import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Haunting Guise (3147) - epic, 1300 g
// Stats: health 200, abilityPower 30
//
// Passive texts and bin values (data/research/sr-items.json):
//   3147#0 Madness: For each second in combat with enemy champions, deal 2% bonus damage, up to 6%.
//       DamageIncreasePerSecond (constant) value: 2, raw: 0.02, displayMultiplier: 100
//       DamageIncreaseMax (constant) value: 6, raw: 0.06, displayMultiplier: 100
//   hidden values: {"BuffCounterDuration":3,"SecondsInCombat":3}

const model: ItemModel = {
  itemId: 3147,
  name: 'Haunting Guise',
  reviewedPatch: '16.23.1',
  textHash: '6e32d1c8e1ed',
  tunables: {
    madnessAverage: { label: 'Average Madness bonus', default: 5, min: 0, max: 6, step: 0.5, unit: '%', help: 'Ramps 2% per second in combat up to 6%. Over a 10 s fight the average is about 5%; shorter fights average less.' },
  },
  referenceUsers: HINT.apBruiser,
  passives: [
    {
      ref: '3147#0', name: 'Madness', kind: 'passive',
      effects: [
        {
          id: 'amp', label: 'Bonus damage while in combat (up to 6%)', grade: 'B', type: 'damageAmp', percent: { $t: 'madnessAverage' }, appliesTo: 'all', uptime: 1,
          notes: 'Same shape as Liandry\'s Torment\'s Suffering. The wiki says the bonus multiplies with other damage amplifiers, so it is not in a unique group.',
          sourceKeys: ['DamageIncreasePerSecond', 'DamageIncreaseMax'],
        },
      ],
    },
  ],
};

export default model;
