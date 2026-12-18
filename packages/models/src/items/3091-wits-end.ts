import type { ItemModel } from '../types.ts';

// Wit's End (3091) - legendary, 2800 g
// Stats: magicResist 45, attackSpeedPercent 50, tenacityPercent 20
//
// Passive texts and bin values (data/research/sr-items.json):
//   3091#0 Fray: Attacks deal 45 bonus magic damage On-Hit.
//       OnHitDamage (calculation) flat: 45, damageTypeEnum: 1

const model: ItemModel = {
  itemId: 3091,
  name: "Wit's End",
  reviewedPatch: '16.23.1',
  textHash: '036cea62563b',
  passives: [
    {
      ref: '3091#0', name: 'Fray', kind: 'passive',
      effects: [
        {
          id: 'on-hit', label: 'On-hit: 45 magic damage', grade: 'B', type: 'damage', damageType: 'magic',
          amount: { base: 45 },
          trigger: { kind: 'onHit' },
          notes: 'Valued as damage in the fight (magic, so the target\'s magic resist reduces it). The attack count includes the item\'s own 50% attack speed.',
          sourceKeys: ['OnHitDamage'],
        },
      ],
    },
  ],
};

export default model;
