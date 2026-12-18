import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Eclipse (6692) - legendary, 2900 g
// Stats: attackDamage 60, abilityHaste 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   6692#0 Ever Rising Moon (cooldown 6 s): Hitting a champion with 2 separate Attacks or Abilities within 2 seconds deals 8% (melee) / 5% (ranged) max health physical damage and grants you a 150 + 0.4 x attackDamage:bonus (melee) / 75 + 0.2 x attackDamage:bonus (ranged) Shield for 2 seconds.
//       Cooldown (constant) value: 6
//       WindowDuration (constant) value: 2
//       MaxHealthDamageCalc (calculation) flat: 8, unit: "percent", ranged{flat: 5, unit: "percent"}
//       ShieldSplit (calculation) flat: 150, ratios: [{"per":"attackDamage:bonus","coefficient":0.4}], ranged{flat: 75, ratios: [{"per":"attackDamage:bonus","coefficient":0.2}]}
//       ShieldDuration (constant) value: 2

const model: ItemModel = {
  itemId: 6692,
  name: 'Eclipse',
  reviewedPatch: '16.23.1',
  textHash: '036479edc29b',
  tunables: {
    shieldUsed: { label: 'Share of the Ever Rising Moon shield absorbed', default: 0.8, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The shield lasts 2 s. In a trade or an all-in most of it is used; when you proc it from range and nobody hits you back, none of it is.' },
  },
  referenceUsers: HINT.fighter,
  passives: [
    {
      ref: '6692#0', name: 'Ever Rising Moon', kind: 'passive',
      effects: [
        {
          id: 'proc', label: 'Two hits within 2 s: 8% (melee) / 5% (ranged) of max health as physical damage (6 s cooldown)', grade: 'B', type: 'damage', damageType: 'physical',
          amount: {}, targetHealth: { stat: 'targetMaxHealth', coeff: 0.08, rangedCoeff: 0.05 },
          trigger: { kind: 'periodic', cooldown: 6 },
          notes: 'Counted on its cooldown (1.67 procs in a 10 s fight): two separate attacks or abilities within 2 s is something every champion manages, so the count does not depend on the champion.',
          sourceKeys: ['MaxHealthDamageCalc', 'Cooldown', 'WindowDuration'],
        },
        {
          id: 'shield', label: 'Two hits within 2 s: 150 + 40% bonus AD (melee) / 75 + 20% bonus AD (ranged) shield for 2 s', grade: 'B', type: 'shield',
          amount: { base: 150, ranged: 75, ratios: [{ stat: 'bonusAd', coeff: 0.4, rangedCoeff: 0.2 }] },
          trigger: { kind: 'periodic', cooldown: 6 }, duration: 2, effectiveness: { $t: 'shieldUsed' },
          notes: 'Bonus AD includes the item\'s own 60.',
          sourceKeys: ['ShieldSplit', 'ShieldDuration', 'Cooldown'],
        },
      ],
    },
  ],
};

export default model;
