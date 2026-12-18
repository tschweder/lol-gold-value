import type { ItemModel } from '../types.ts';

// Doran's Blade (1055) - starter, 450 g
// Stats: health 80, attackDamage 10, omnivampPercent 2.5
// Item limit groups: DoransItems (with Scorchclaw Pup, Celestial Opposition, Doran's Shield, Solstice Sleigh, Doran's Ring, Gustwalker Hatchling, Mosstomper Seedling, Bloodsong, …)

const model: ItemModel = {
  itemId: 1055,
  name: "Doran's Blade",
  reviewedPatch: '16.23.1',
  textHash: '4f53cda18c2b',
  passives: [],
};

export default model;
