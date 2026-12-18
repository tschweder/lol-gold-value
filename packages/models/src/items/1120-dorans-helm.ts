import type { ItemModel } from '../types.ts';

// Doran's Helm (1120) - starter, 450 g
// Stats: health 150, armor 8, magicResist 8
// Item limit groups: DoransItems (with Scorchclaw Pup, Celestial Opposition, Doran's Shield, Doran's Blade, Solstice Sleigh, Doran's Ring, Gustwalker Hatchling, Mosstomper Seedling, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   1120#0 Helping Hand: Attacks deal 5 bonus physical damage to minions.
//       BonusDamageToMinions (constant) value: 5

const model: ItemModel = {
  itemId: 1120,
  name: "Doran's Helm",
  reviewedPatch: '16.23.1',
  textHash: '84152dc7720f',
  passives: [
    {
      ref: '1120#0', name: 'Helping Hand', kind: 'passive',
      effects: [{ id: 'minions', label: 'Bonus damage to minions', grade: 'C', type: 'ignored', reason: 'Minion-only: no value in a champion fight.' }],
    },
  ],
};

export default model;
