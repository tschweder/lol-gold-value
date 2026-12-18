import type { ItemModel } from '../types.ts';

// Control Ward (2055) - consumable, 75 g
// Stats: none
//
// Passive texts and bin values (data/research/sr-items.json):
//   2055#0 [active] Consume: Places a Control Ward that grants vision and reveals enemy Stealth Wards, traps and Camouflaged enemies.

const model: ItemModel = {
  itemId: 2055,
  name: 'Control Ward',
  reviewedPatch: '16.23.1',
  textHash: '9d91a7a30649',
  tunables: {
    wardGold: { label: 'Value of one Control Ward', default: 75, min: 0, max: 150, step: 5, unit: 'g', help: 'Judgment call. 75 g is simply the shop price: the Control Ward is the only ward that is sold, so it is the price anchor for vision, the way Long Sword is for attack damage.' },
  },
  passives: [
    {
      ref: '2055#0', name: 'Consume', kind: 'active',
      effects: [
        {
          id: 'vision', label: 'A Control Ward: vision, reveals wards, traps and camouflage', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'wardGold' },
          rationale: 'Vision is outside the fight the model evaluates, so no damage or health number can price it. The Control Ward is the only pure vision item with a shop price, 75 g, and it has no other effect, so that price is used as the anchor for vision (the way the wiki prices a stat from the basic item that sells it). The item is therefore 100% efficient by construction; the wards on trinkets and support items are estimated relative to it.',
        },
      ],
    },
  ],
  modelNotes: 'The 75 g is an anchor, not a measurement. After the support quest the shop price drops to 40 g (wiki); that discount is not modelled. Up to 2 can be carried.',
};

export default model;
