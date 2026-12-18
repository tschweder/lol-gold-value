import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Nashor's Tooth (3115) - legendary, 2900 g
// Stats: abilityPower 80, attackSpeedPercent 50, abilityHaste 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   3115#0 Icathian Bite: Attacks deal 15 + 0.15 x abilityPower:total bonus magic damage On-Hit.
//       TotalOnHitDamage (calculation) flat: 15, ratios: [{"per":"abilityPower:total","coefficient":0.15}], damageTypeEnum: 1

const model: ItemModel = {
  itemId: 3115,
  name: "Nashor's Tooth",
  reviewedPatch: '16.23.1',
  textHash: 'd01dd3da6cab',
  referenceUsers: { ...HINT.apAttacker, include: ['Kayle', 'Kaisa', 'Katarina', 'Gwen', 'Teemo', 'Azir'] },
  passives: [
    {
      ref: '3115#0', name: 'Icathian Bite', kind: 'passive',
      effects: [
        {
          id: 'on-hit', label: 'On-hit: 15 (+15% AP) magic damage', grade: 'B', type: 'damage', damageType: 'magic',
          amount: { base: 15, ratios: [{ stat: 'ap', coeff: 0.15 }] },
          trigger: { kind: 'onHit' },
          notes: 'Ability power in the ratio includes the item\'s own 80; attack count includes its 50% attack speed.',
          sourceKeys: ['TotalOnHitDamage'],
        },
      ],
    },
  ],
};

export default model;
