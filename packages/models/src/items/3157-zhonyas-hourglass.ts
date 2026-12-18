import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Zhonya's Hourglass (3157) - legendary, 3250 g
// Stats: abilityPower 105, armor 50
//
// Passive texts and bin values (data/research/sr-items.json):
//   3157#0 [active] Time Stop (cooldown 120 s): Enter Stasis for 2.5 seconds.
//       Cooldown (constant) value: 120
//       Duration (constant) value: 2.5

const model: ItemModel = {
  itemId: 3157,
  name: "Zhonya's Hourglass",
  reviewedPatch: '16.23.1',
  textHash: '6c0f475d9b5b',
  tunables: {
    stasisGold: { label: 'Value of Stasis', default: 350, min: 0, max: 1800, step: 50, unit: 'g', help: 'Judgment call. 2.5 s untargetable, ready in 43% of the fights (120 s cooldown); see the rationale on the effect.' },
  },
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '3157#0', name: 'Time Stop', kind: 'active',
      effects: [
        {
          id: 'stasis', label: 'Stasis for 2.5 s', grade: 'C', type: 'utility', kind: 'stasis', estimateGold: { $t: 'stasisGold' },
          rationale: 'Stasis denies about 2.5 s of focused damage. A focused champion takes roughly 250 damage per second at the mid-game presets, so that is about 650 health, or 1700 g at the health price (2.67 g), in a fight where it is used. With a 120 s cooldown it is ready in 90 / (90 + 120) = 43% of the fights (730 g), and it is counted at about half of that because you cannot act during it and enemies often simply wait it out: 350 g.',
          sourceKeys: ['Duration', 'Cooldown'],
          uniqueGroup: 'Stasis',
        },
      ],
    },
  ],
};

export default model;
