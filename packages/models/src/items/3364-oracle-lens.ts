import type { ItemModel } from '../types.ts';

// Oracle Lens (3364) - trinket, 0 g
// Stats: none
//
// Passive texts and bin values (data/research/sr-items.json):
//   3364#0 [active] Active (cooldown 160 s): Reveals enemy Stealth Wards and traps around you for 8 seconds.
//       StartingSingleChargeTime (constant) value: 160
//       EndingSingleChargeTime (constant) value: 100
//       MaxAmmo (constant) value: 2
//       Duration (constant) value: 8
//   hidden values: {"GameTimeThreshold":14,"MaxAmmoPre":1,"StartingRadius":600,"EndingRadius":750}

const model: ItemModel = {
  itemId: 3364,
  name: 'Oracle Lens',
  reviewedPatch: '16.23.1',
  textHash: '64e790b283c6',
  tunables: {
    visionGold: { label: 'Value of the vision denied', default: 100, min: 0, max: 600, step: 10, unit: 'g', help: 'Judgment call. About 7 sweeps over 15 minutes (one charge every 160 s early, 100 s late), each finding an enemy ward about half the time; a ward removed is counted like a ward placed, 30 g (40% of a 75 g Control Ward).' },
  },
  passives: [
    {
      ref: '3364#0', name: 'Active', kind: 'active',
      effects: [
        {
          id: 'sweep', label: 'Reveal and disable nearby wards and traps for 8 s', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'visionGold' },
          rationale: 'Vision is outside the fight the model evaluates, so this is a market comparable. The only ward the shop sells is the Control Ward at 75 g; a Stealth Ward is counted at 40% of that (30 g), and removing an enemy ward is counted as worth what placing one is. A charge returns every 160 s early and every 100 s late (about 130 s in between), so about 7 sweeps in the 15 minutes the scenario holds an item; about half of them find a ward: 7 × 0.5 × 30 g = 105 g, rounded to 100 g.',
          sourceKeys: ['StartingSingleChargeTime', 'EndingSingleChargeTime', 'MaxAmmo', 'Duration'],
        },
      ],
    },
  ],
  modelNotes: 'A free trinket: it has no cost, so no efficiency can be shown. The number is a rough estimate anchored on the Control Ward price, not a measurement. Revealing camouflaged champions and traps, and the gold for killing wards, are not counted separately.',
};

export default model;
