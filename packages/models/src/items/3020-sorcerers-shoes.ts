import type { ItemModel } from '../types.ts';

// Sorcerer's Shoes (3020) - boots, 1100 g
// Stats: moveSpeedFlat 45, magicPenFlat 12
// Item limit groups: Boots (with Chainlaced Crushers, Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Spellslinger's Shoes, Ionian Boots of Lucidity, Armored Advance, …); BootsWithoutActives (with Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Ionian Boots of Lucidity, Boots of Swiftness, Boots, Berserker's Greaves)

const model: ItemModel = {
  itemId: 3020,
  name: "Sorcerer's Shoes",
  reviewedPatch: '16.23.1',
  textHash: '4f53cda18c2b',
  passives: [],
};

export default model;
