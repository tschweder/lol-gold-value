import type { ItemModel } from '../types.ts';

// Spellslinger's Shoes (3175) - boots, 1100 g
// Stats: moveSpeedFlat 45, magicPenFlat 20, magicPenPercent 8
// Item limit groups: Boots (with Chainlaced Crushers, Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Ionian Boots of Lucidity, Armored Advance, Crimson Lucidity, …)

const model: ItemModel = {
  itemId: 3175,
  name: "Spellslinger's Shoes",
  reviewedPatch: '16.23.1',
  textHash: '4f53cda18c2b',
  passives: [],
};

export default model;
