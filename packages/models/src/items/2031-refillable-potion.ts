import type { ItemModel } from '../types.ts';

// Refillable Potion (2031) - consumable, 150 g
// Stats: none
// Item limit groups: Potion (with Health Potion)
//
// Passive texts and bin values (data/research/sr-items.json):
//   2031#0 [active] Active: Restores 100 Health over 12 seconds. / Refills upon visiting the shop.
//       MaxCharges (constant) value: 2
//       HealAmount (constant) value: 100
//       PotionDuration (constant) value: 12
//   hidden values: {"ManaAmount":0}

const model: ItemModel = {
  itemId: 2031,
  name: 'Refillable Potion',
  reviewedPatch: '16.23.1',
  textHash: 'c83adaa8b5e8',
  tunables: {
    chargesPerFight: { label: 'Charges drunk per fight', default: 0.6, min: 0, max: 2, step: 0.1, unit: 'per fight', help: '2 charges per shop visit. With a fight every 90 s and a visit to the shop about every third fight, that is about 0.6 charges per fight. Lower it for the later game, when the potion is rarely used.' },
  },
  passives: [
    {
      ref: '2031#0', name: 'Active', kind: 'active',
      effects: [
        {
          id: 'heal', label: 'Restores 100 health over 12 s per charge (2 charges)', grade: 'B', type: 'heal',
          amount: { base: 100 }, trigger: { kind: 'oncePerFight', times: { $t: 'chargesPerFight' } },
          notes: 'The heal is counted in full even though it takes 12 s, because potions are normally drunk between trades.',
          sourceKeys: ['HealAmount', 'PotionDuration', 'MaxCharges'],
        },
        { id: 'refill', label: 'Refills at the shop', grade: 'B', type: 'ignored', reason: 'Counted inside the heal: the refill is what sets the number of charges drunk per fight.' },
      ],
    },
  ],
  modelNotes: 'Valued as healing per fight over the time it is held. Lane sustain (staying for more minion gold and experience) is not modelled.',
};

export default model;
