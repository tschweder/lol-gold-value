import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Seeker's Armguard (2420) - epic, 1600 g
// Stats: abilityPower 40, armor 25
// Item limit groups: StopwatchGroup (with Shattered Armguard)
//
// Passive texts and bin values (data/research/sr-items.json):
//   2420#0 [active] Time Stop: Enter Stasis for 2.5 seconds.
//       Duration (constant) value: 2.5

const model: ItemModel = {
  itemId: 2420,
  name: "Seeker's Armguard",
  reviewedPatch: '16.23.1',
  textHash: '6c0f475d9b5b',
  tunables: {
    stasisGold: { label: 'Value of the single-use Stasis', default: 225, min: 0, max: 900, step: 25, unit: 'g', help: 'Judgment call. The same Stasis as Zhonya\'s Hourglass, but it works once and then the item is a Shattered Armguard: one use spread over about three or four fights before you upgrade.' },
  },
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '2420#0', name: 'Time Stop', kind: 'active',
      effects: [
        {
          id: 'stasis', label: 'Stasis for 2.5 s, single use', grade: 'C', type: 'utility', kind: 'stasis', estimateGold: { $t: 'stasisGold' },
          rationale: 'Same effect as Zhonya\'s Hourglass: 2.5 s of denied focus is about 650 health or 1700 g at the health price (2.67 g) in the fight where it is used, counted at half because you cannot act and enemies can wait it out: 850 g per use. The Armguard has one use in total; held for three or four fights before it is upgraded, that is about one fight in three and a half: 850 x 0.28 = about 240 g, rounded down to 225 g.',
          sourceKeys: ['Duration'],
          uniqueGroup: 'Stasis',
        },
      ],
    },
  ],
  modelNotes: 'After the use the item becomes Shattered Armguard (2421), which is a separate row with no active. Upgrading either one to Zhonya\'s Hourglass gives the full repeatable active.',
};

export default model;
