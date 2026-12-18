import type { ItemModel } from '../types.ts';

// Recurve Bow (1043) - epic, 700 g
// Stats: attackSpeedPercent 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   1043#0 Sting: Attacks deal 15 bonus physical damage On-Hit.
//       OnHitDamage (constant) value: 15

const model: ItemModel = {
  itemId: 1043,
  name: 'Recurve Bow',
  reviewedPatch: '16.23.1',
  textHash: '51a5fa52e618',
  passives: [
    {
      ref: '1043#0', name: 'Sting', kind: 'passive',
      effects: [
        {
          id: 'on-hit', label: '15 physical damage on hit', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { base: 15 },
          trigger: { kind: 'onHit' },
          notes: 'Valued as damage in the fight (physical, so the target\'s armor reduces it). The wiki instead prices it at 21.67 g per point, which is simply this item\'s leftover cost and would make Recurve Bow exactly 100% efficient by construction.',
          sourceKeys: ['OnHitDamage'],
        },
      ],
    },
  ],
};

export default model;
