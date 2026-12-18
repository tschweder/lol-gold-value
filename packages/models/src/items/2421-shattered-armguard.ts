import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Shattered Armguard (2421) - epic, 1600 g
// Stats: abilityPower 40, armor 25
// Item limit groups: StopwatchGroup (with Seeker's Armguard)
//
// Passive texts and bin values (data/research/sr-items.json):
//   2421#0 Shattered Time: Armguard is broken, but can still be upgraded. / After breaking one Armguard, the shopkeeper will only sell you Shattered Armguard.

const model: ItemModel = {
  itemId: 2421,
  name: 'Shattered Armguard',
  reviewedPatch: '16.23.1',
  textHash: 'ac3290264883',
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '2421#0', name: 'Shattered Time', kind: 'passive',
      effects: [
        { id: 'broken', label: 'Broken, but can still be upgraded', grade: 'C', type: 'ignored', reason: 'Flavour and recipe text: the Stasis has been used, the item keeps its stats and still builds into Zhonya\'s Hourglass. No effect in a fight.' },
        { id: 'shop-rule', label: 'The shop only sells you Shattered Armguard afterwards', grade: 'C', type: 'ignored', reason: 'Shop rule (you cannot buy a second single-use Stasis). No effect in a fight.' },
      ],
    },
  ],
  modelNotes: 'This is Seeker\'s Armguard after its single-use Stasis: stats only.',
};

export default model;
