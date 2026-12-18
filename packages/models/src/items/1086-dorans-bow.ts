import type { ItemModel } from '../types.ts';

// Doran's Bow (1086) - starter, 400 g
// Stats: attackDamage 7, attackSpeedPercent 15, omnivampPercent 1.5
// Item limit groups: DoransItems (with Scorchclaw Pup, Celestial Opposition, Doran's Shield, Doran's Blade, Solstice Sleigh, Doran's Ring, Gustwalker Hatchling, Mosstomper Seedling, …)

const model: ItemModel = {
  itemId: 1086,
  name: "Doran's Bow",
  reviewedPatch: '16.23.1',
  textHash: '4f53cda18c2b',
  passives: [],
};

export default model;
