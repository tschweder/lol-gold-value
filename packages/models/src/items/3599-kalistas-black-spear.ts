import type { ItemModel } from '../types.ts';

// Kalista's Black Spear (3599) - champion-specific, 0 g
// Stats: none
// Item limit groups: TheBlackSpear (with Kalista's Black Spear)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3599#0 [active] Active - Consume: Bind with an ally for the remainder of the game, becoming Oathsworn Allies. Oathsworn empowers you both while near one another.

const model: ItemModel = {
  itemId: 3599,
  name: "Kalista's Black Spear",
  reviewedPatch: '16.23.1',
  textHash: 'f30b7958df89',
  passives: [
    {
      ref: '3599#0', name: 'Active - Consume', kind: 'active',
      effects: [
        { id: 'oathsworn', label: 'Bind an ally as Oathsworn', grade: 'C', type: 'ignored', reason: "Not an item in the gold sense: it costs 0 g, only Kalista can take it, and it is the switch for her own passive and ultimate. What Oathsworn does is part of Kalista's kit, so a gold number here would be meaningless." },
      ],
    },
  ],
  modelNotes: "Kalista's Black Spear has no shop value. Its effect (the Oathsworn bond) belongs to Kalista's kit, not to an item passive, and is deliberately not valued.",
};

export default model;
