import type { ItemModel } from '../types.ts';

// Mercury's Treads (3111) - boots, 1250 g
// Stats: magicResist 20, moveSpeedFlat 45, tenacityPercent 30
// Item limit groups: Boots (with Chainlaced Crushers, Gluttonous Greaves, Plated Steelcaps, Immortal Path, Spellslinger's Shoes, Ionian Boots of Lucidity, Armored Advance, Crimson Lucidity, …); BootsWithoutActives (with Gluttonous Greaves, Plated Steelcaps, Immortal Path, Ionian Boots of Lucidity, Boots of Swiftness, Boots, Berserker's Greaves, Sorcerer's Shoes)

const model: ItemModel = {
  itemId: 3111,
  name: "Mercury's Treads",
  reviewedPatch: '16.23.1',
  textHash: '4f53cda18c2b',
  passives: [],
};

export default model;
