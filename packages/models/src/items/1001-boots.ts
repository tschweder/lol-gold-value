import type { ItemModel } from '../types.ts';

// Boots (1001) - boots, 300 g
// Stats: moveSpeedFlat 25
// Item limit groups: Boots (with Chainlaced Crushers, Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Spellslinger's Shoes, Ionian Boots of Lucidity, Armored Advance, …); BootsWithoutActives (with Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Ionian Boots of Lucidity, Boots of Swiftness, Berserker's Greaves, Sorcerer's Shoes)

const model: ItemModel = {
  itemId: 1001,
  name: 'Boots',
  reviewedPatch: '16.23.1',
  textHash: '4f53cda18c2b',
  passives: [],
};

export default model;
