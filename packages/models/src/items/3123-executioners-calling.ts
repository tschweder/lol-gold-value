import type { ItemModel } from '../types.ts';

// Executioner's Calling (3123) - epic, 800 g
// Stats: attackDamage 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   3123#0 Grievous Wounds: Dealing physical damage to champions applies 40% Wounds for 3 seconds.
//       GrievousAmount (constant) value: 40, raw: 0.4, displayMultiplier: 100
//       GrievousDuration (constant) value: 3

const model: ItemModel = {
  itemId: 3123,
  name: "Executioner's Calling",
  reviewedPatch: '16.23.1',
  textHash: '2272c801173a',
  tunables: {
    woundsGold: { label: 'Value of 40% Grievous Wounds', default: 275, min: 0, max: 1200, step: 25, unit: 'g', help: 'One value for every Grievous Wounds item (convention). Worth nothing against a team without healing and several times more against heavy healing; see the rationale on the effect.' },
  },
  passives: [
    {
      ref: '3123#0', name: 'Grievous Wounds', kind: 'passive',
      effects: [
        {
          id: 'wounds', label: '40% Grievous Wounds for 3 s on physical damage', grade: 'C', type: 'utility', kind: 'antiHeal', estimateGold: { $t: 'woundsGold' },
          rationale: 'One value for every item that applies Grievous Wounds: 275 g, what Executioner\'s Calling charges for it (800 g for 15 attack damage worth 525 g; Oblivion Orb charges 300 g by the same sum, Bramble Vest 200 g on top of its armor). Cross-check: an enemy who heals 300 health during the fight loses 120 of it, which is 320 g at the health price. Enemy healing is not in the fight model, so this is an average over opponents: nothing against a team without healing, several times more against Soraka, Aatrox or Vladimir. Counted once per build (unique group Grievous Wounds).',
          sourceKeys: ['GrievousAmount', 'GrievousDuration'],
          uniqueGroup: 'Grievous Wounds',
        },
      ],
    },
  ],
  modelNotes: 'By construction the default makes this item exactly 100% efficient: its own leftover cost is the price used for the passive. Grievous Wounds from several items do not stack; all carriers share the unique group "Grievous Wounds".',
};

export default model;
