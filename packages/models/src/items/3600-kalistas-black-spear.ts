import type { ItemModel } from '../types.ts';

// Kalista's Black Spear (3600) - champion-specific, 0 g
// Stats: none
// Item limit groups: TheBlackSpear (with Kalista's Black Spear)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3600#0 [active] Active - Consume: Bind with an ally for the remainder of the game, becoming Oathsworn Allies. Oathsworn empowers you both while near one another. / Required to use Kalista's Ultimate Ability.

const model: ItemModel = {
  itemId: 3600,
  name: "Kalista's Black Spear",
  reviewedPatch: '16.23.1',
  textHash: '3fc2db183787',
  passives: [
    {
      ref: '3600#0', name: 'Active - Consume', kind: 'active',
      effects: [
        { id: 'oathsworn', label: 'Bind an ally as Oathsworn', grade: 'C', type: 'ignored', reason: "Not an item in the gold sense: it costs 0 g and is the switch for Kalista's ultimate (this copy is the one a champion who has taken her ultimate receives; the game data ties it to Sylas). What Oathsworn does is part of that kit, so a gold number here would be meaningless." },
      ],
    },
  ],
  modelNotes: "Kalista's Black Spear has no shop value. Its effect (the Oathsworn bond, required for Kalista's ultimate) belongs to a champion kit, not to an item passive, and is deliberately not valued.",
};

export default model;
