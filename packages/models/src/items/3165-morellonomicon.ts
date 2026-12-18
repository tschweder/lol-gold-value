import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Morellonomicon (3165) - legendary, 2850 g
// Stats: health 350, abilityPower 75, abilityHaste 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   3165#0 Grievous Wounds: Dealing magic damage to champions applies 40% Wounds for 3 seconds.
//       GrievousAmount (constant) value: 40, raw: 0.4, displayMultiplier: 100
//       GrievousDuration (constant) value: 3

const model: ItemModel = {
  itemId: 3165,
  name: 'Morellonomicon',
  reviewedPatch: '16.23.1',
  textHash: '7e407403e565',
  tunables: {
    woundsGold: { label: 'Value of 40% Grievous Wounds', default: 275, min: 0, max: 1200, step: 25, unit: 'g', help: 'One value for every Grievous Wounds item (convention). Worth nothing against a team without healing and several times more against heavy healing; see the rationale on the effect.' },
  },
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '3165#0', name: 'Grievous Wounds', kind: 'passive',
      effects: [
        {
          id: 'wounds', label: '40% Grievous Wounds for 3 s on magic damage', grade: 'C', type: 'utility', kind: 'antiHeal', estimateGold: { $t: 'woundsGold' },
          rationale: 'One value for every item that applies Grievous Wounds: 275 g, what Executioner\'s Calling charges for it (800 g for 15 attack damage worth 525 g; Oblivion Orb charges 300 g by the same sum, Bramble Vest 200 g on top of its armor). Cross-check: an enemy who heals 300 health during the fight loses 120 of it, which is 320 g at the health price. Enemy healing is not in the fight model, so this is an average over opponents: nothing against a team without healing, several times more against Soraka, Aatrox or Vladimir. Counted once per build (unique group Grievous Wounds).',
          sourceKeys: ['GrievousAmount', 'GrievousDuration'],
          uniqueGroup: 'Grievous Wounds',
        },
      ],
    },
  ],
  modelNotes: 'Grievous Wounds from several items does not stack; all of them share the unique group "Grievous Wounds".',
};

export default model;
