import type { ItemModel } from '../types.ts';

// Health Potion (2003) - consumable, 50 g
// Stats: none
// Item limit groups: Potion (with Refillable Potion)
//
// Passive texts and bin values (data/research/sr-items.json):
//   2003#0 [active] Consume: Restores 120 Health over 15 seconds.
//       HealAmount (constant) value: 120
//       PotionDuration (constant) value: 15

const model: ItemModel = {
  itemId: 2003,
  name: 'Health Potion',
  reviewedPatch: '16.23.1',
  textHash: 'f12eb071138f',
  tunables: {
    potionsPerFight: { label: 'Potions drunk per fight', default: 0.1, min: 0, max: 1, step: 0.05, unit: 'per fight', help: 'One potion is one heal. The scenario holds an item for 15 minutes with a fight every 90 s (10 fights), so a single potion covers 1 fight in 10. Set 1 to see what a potion is worth in the fight you drink it for.' },
  },
  passives: [
    {
      ref: '2003#0', name: 'Consume', kind: 'active',
      effects: [
        {
          id: 'heal', label: 'Restores 120 health over 15 s (single use)', grade: 'B', type: 'heal',
          amount: { base: 120 }, trigger: { kind: 'oncePerFight', times: { $t: 'potionsPerFight' } },
          notes: 'A consumable is used once, so its heal is spread over the fights of the time an item is held (15 minutes, 10 fights): one tenth of a potion per fight. The heal is counted in full even though it takes 15 s, because potions are normally drunk between trades.',
          sourceKeys: ['HealAmount', 'PotionDuration'],
        },
      ],
    },
  ],
  modelNotes: 'Valued as one heal spread over the scenario\'s 15 minutes, not as a permanent effect. Lane sustain (staying for more minion gold and experience) is the real reason to buy it and is not modelled. Up to 5 can be carried.',
};

export default model;
