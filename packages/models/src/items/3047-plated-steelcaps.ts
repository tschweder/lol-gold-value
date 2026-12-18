import type { ItemModel } from '../types.ts';

// Plated Steelcaps (3047) - boots, 1200 g
// Stats: armor 25, moveSpeedFlat 45
// Item limit groups: Boots (with Chainlaced Crushers, Gluttonous Greaves, Immortal Path, Mercury's Treads, Spellslinger's Shoes, Ionian Boots of Lucidity, Armored Advance, Crimson Lucidity, …); BootsWithoutActives (with Gluttonous Greaves, Immortal Path, Mercury's Treads, Ionian Boots of Lucidity, Boots of Swiftness, Boots, Berserker's Greaves, Sorcerer's Shoes)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3047#0 Plating: Reduces incoming damage from Attacks by 10%.
//       Effect1Amount (constant) value: 10, raw: 0.1, displayMultiplier: 100
//   hidden values: {"FeatsArmor":5}

const model: ItemModel = {
  itemId: 3047,
  name: 'Plated Steelcaps',
  reviewedPatch: '16.23.1',
  textHash: '91917bbd9980',
  passives: [
    {
      ref: '3047#0', name: 'Plating', kind: 'passive',
      effects: [
        { id: 'plating', label: '10% less damage from basic attacks', grade: 'B', type: 'damageReduction', percent: 10, appliesTo: 'attacks', uptime: 1, sourceKeys: ['Effect1Amount'],
          notes: 'The share of incoming damage that is basic attacks comes from the scenario (physical share × 70%).' },
      ],
    },
  ],
};

export default model;
