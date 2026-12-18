import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Hextech Alternator (3145) - epic, 1100 g
// Stats: abilityPower 45
//
// Passive texts and bin values (data/research/sr-items.json):
//   3145#0 Revved (cooldown 40 s): Damaging a champion deals 65 bonus magic damage.
//       Cooldown (constant) value: 40
//       DamageAmount (calculation) flat: 65

const model: ItemModel = {
  itemId: 3145,
  name: 'Hextech Alternator',
  reviewedPatch: '16.23.1',
  textHash: '9deaab5eae37',
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '3145#0', name: 'Revved', kind: 'passive',
      effects: [
        {
          id: 'proc', label: '65 bonus magic damage, 40 s cooldown', grade: 'B', type: 'damage', damageType: 'magic',
          amount: { base: 65 },
          trigger: { kind: 'periodic', cooldown: 40 },
          notes: 'Triggers on any damage to a champion; with a 40 s cooldown that is once per fight.',
          sourceKeys: ['DamageAmount', 'Cooldown'],
        },
      ],
    },
  ],
};

export default model;
