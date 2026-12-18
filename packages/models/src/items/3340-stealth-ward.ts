import type { ItemModel } from '../types.ts';

// Stealth Ward (3340) - trinket, 0 g
// Stats: none
//
// Passive texts and bin values (data/research/sr-items.json):
//   3340#0 [active] Active (cooldown 210 s): Places an Invisible Stealth Ward that grants vision for 90-120 seconds.
//       StartingSingleChargeTime (constant) value: 210
//       EndingSingleChargeTime (constant) value: 90
//       Effect5Amount (constant) value: 2
//       Effect1Amount (constant) value: 90
//       Effect3Amount (constant) value: 120
//   hidden values: {"MaxWardsPlaced":3,"GameTimeThreshold":14,"MaxAmmo":2}

const model: ItemModel = {
  itemId: 3340,
  name: 'Stealth Ward',
  reviewedPatch: '16.23.1',
  textHash: '5fc909a06062',
  tunables: {
    visionGold: { label: 'Value of the wards placed', default: 180, min: 0, max: 600, step: 10, unit: 'g', help: 'Judgment call. About 6 Stealth Wards placed over 15 minutes (one charge every 210 s early, 90 s late) at 30 g each, which is 40% of a 75 g Control Ward.' },
  },
  passives: [
    {
      ref: '3340#0', name: 'Active', kind: 'active',
      effects: [
        {
          id: 'vision', label: 'Stealth Wards (2 charges, one every 210 to 90 s)', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'visionGold' },
          rationale: 'Vision is outside the fight the model evaluates, so this is a market comparable. The only ward the shop sells is the Control Ward at 75 g. A Stealth Ward is invisible, but it expires after 90 to 120 s and does not disable enemy wards, so it is counted at 40% of that: 30 g. A charge returns every 210 s early and every 90 s late (about 150 s in between), so about 6 wards are placed in the 15 minutes the scenario holds an item: 6 × 30 g = 180 g.',
          sourceKeys: ['StartingSingleChargeTime', 'EndingSingleChargeTime', 'Effect1Amount', 'Effect3Amount', 'MaxAmmo'],
        },
      ],
    },
  ],
  modelNotes: 'A free trinket: it has no cost, so no efficiency can be shown. The number is a rough vision estimate anchored on the Control Ward price, not a measurement; map control cannot be expressed in the fight model.',
};

export default model;
