import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Axiom Arc (6696) - legendary, 2750 g
// Stats: attackDamage 55, abilityHaste 20, lethality 18
//
// Passive texts and bin values (data/research/sr-items.json):
//   6696#0 Flux: When a champion that you damaged within 3 seconds dies, refund 10 + 0.25 x lethality:total% of your Ultimate Ability's total cooldown.
//       ResetWindow (constant) value: 3
//       UltimateRefund (calculation) flat: 10, ratios: [{"per":"lethality:total","coefficient":0.25}]
//   hidden values: {"LethalityAmount":18}

const model: ItemModel = {
  itemId: 6696,
  name: 'Axiom Arc',
  reviewedPatch: '16.23.1',
  textHash: 'a8ad2a5073db',
  tunables: {
    takedownsPerFight: { label: 'Takedowns per fight', default: 1, min: 0, max: 5, step: 0.25, unit: 'takedowns', help: 'Champions that die within 3 s of your damage, per fight. Each one refunds part of your ultimate cooldown.' },
  },
  referenceUsers: HINT.adAssassin,
  passives: [
    {
      ref: '6696#0', name: 'Flux', kind: 'passive',
      effects: [
        {
          id: 'refund', label: 'Takedowns refund 10% (+0.25% per lethality) of the ultimate cooldown', grade: 'B', type: 'cooldownRefund', ability: 'ultimate',
          percent: { base: 10, ratios: [{ stat: 'lethality', coeff: 0.25 }] },
          trigger: { kind: 'oncePerFight', times: { $t: 'takedownsPerFight' } },
          notes: 'Lethality in the ratio is your total lethality, including the item\'s own 18. Worth nothing if your ultimate is a toggle or already up for every fight.',
          sourceKeys: ['UltimateRefund', 'ResetWindow'],
        },
      ],
    },
  ],
};

export default model;
