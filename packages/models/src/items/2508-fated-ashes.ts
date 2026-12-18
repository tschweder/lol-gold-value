import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Fated Ashes (2508) - epic, 900 g
// Stats: abilityPower 30
//
// Passive texts and bin values (data/research/sr-items.json):
//   2508#0 Inflame: Damaging Abilities deal 15 bonus magic damage over 3 seconds. / Deals an additional 45 magic damage to monsters.
//       BurnFlatDamagePerSecond (constant) value: 15, raw: 5, displayMultiplier: 3
//       BurnDuration (constant) value: 3
//       MonsterDamageBonus (constant) value: 45, raw: 15, displayMultiplier: 3
//   hidden values: {"TickFrequency":0.5}

const model: ItemModel = {
  itemId: 2508,
  name: 'Fated Ashes',
  reviewedPatch: '16.23.1',
  textHash: '514e119dfb14',
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '2508#0', name: 'Inflame', kind: 'passive',
      effects: [
        {
          id: 'burn', label: 'Burn: 15 magic damage over 3 s', grade: 'B', type: 'damage', damageType: 'magic',
          amount: { base: 15 }, duration: 3,
          trigger: { kind: 'onAbilityHit', perTarget: true },
          notes: 'The 15 is the total over the 3 s burn (5 per second). Each damaging ability refreshes it; the engine caps it at the length of the fight.',
          sourceKeys: ['BurnFlatDamagePerSecond', 'BurnDuration'],
        },
        { id: 'monsters', label: '45 additional damage to monsters', grade: 'C', type: 'ignored', reason: 'Monster-only: no value in a champion fight.' },
      ],
    },
  ],
};

export default model;
