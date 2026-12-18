import type { ItemModel } from '../types.ts';

// Berserker's Greaves (3006) - boots, 1100 g
// Stats: attackSpeedPercent 30, moveSpeedFlat 45
// Item limit groups: Boots (with Chainlaced Crushers, Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Spellslinger's Shoes, Ionian Boots of Lucidity, Armored Advance, …); BootsWithoutActives (with Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Ionian Boots of Lucidity, Boots of Swiftness, Boots, Sorcerer's Shoes)

const model: ItemModel = {
  itemId: 3006,
  name: "Berserker's Greaves",
  reviewedPatch: '16.23.1',
  textHash: '4f53cda18c2b',
  passives: [],
};

export default model;
