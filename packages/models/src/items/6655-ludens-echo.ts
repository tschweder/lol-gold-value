import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Luden's Echo (6655) - legendary, 2750 g
// Stats: mana 600, abilityPower 100, abilityHaste 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   6655#0 Echo (cooldown 12 s): Damaging Abilities fire 6 Echoes that deal 75 + 0.05 x abilityPower:total bonus magic damage to the target and nearby enemies. Remaining Echoes fire on the primary target, dealing 20% damage. (Maximum: 150 + 0.1 x abilityPower:total)
//       Cooldown (constant) value: 12
//       MaxCharges (constant) value: 6
//       Damage (calculation) flat: 75, ratios: [{"per":"abilityPower:total","coefficient":0.05}]
//       RepeatDamageReduction (constant) value: 20, raw: 0.2, displayMultiplier: 100
//       SingleTargetMax (calculation) flat: 150, ratios: [{"per":"abilityPower:total","coefficient":0.1}]
//   hidden values: {"MissileRange":650}

const model: ItemModel = {
  itemId: 6655,
  name: "Luden's Echo",
  reviewedPatch: '16.23.1',
  textHash: '5892391aa42b',
  referenceUsers: HINT.manaMage,
  passives: [
    {
      ref: '6655#0', name: 'Echo', kind: 'passive',
      effects: [
        {
          id: 'echo', label: 'Echo: 75 (+5% AP) magic damage to the target and nearby enemies', grade: 'B', type: 'damage', damageType: 'magic', aoe: true,
          amount: { base: 75, ratios: [{ stat: 'ap', coeff: 0.05 }] },
          trigger: { kind: 'onAbilityHit', cooldown: 12 },
          notes: 'One Echo to each enemy hit (up to six). With a 12 s cooldown it fires once per fight.',
          sourceKeys: ['Damage', 'Cooldown', 'MaxCharges'],
        },
        {
          id: 'echo-repeat', label: 'Unused Echoes hit the primary target again for 20% each', grade: 'B', type: 'damage', damageType: 'magic',
          // 6 Echoes - 1.5 enemies hit = 4.5 left over, each 20% of 75 (+5% AP)
          amount: { base: 67.5, ratios: [{ stat: 'ap', coeff: 0.045 }] },
          trigger: { kind: 'onAbilityHit', cooldown: 12 },
          notes: 'The number of leftover Echoes depends on how many enemies are near the target. The amount is fixed at the default scenario\'s 1.5 enemies hit: 4.5 leftover Echoes × 20% × (75 + 5% AP). Against a lone target it would be 5 Echoes (75 + 5% AP, the tooltip\'s maximum of 150 + 10% AP in total); it does not follow the scenario if you change "enemies hit".',
          sourceKeys: ['RepeatDamageReduction', 'SingleTargetMax', 'MaxCharges', 'Damage'],
        },
      ],
    },
  ],
  modelNotes: 'Total at the default 1.5 enemies hit: 180 (+12% AP) per proc, against 150 (+10% AP) on a lone target and 450 (+30% AP) spread over six.',
};

export default model;
