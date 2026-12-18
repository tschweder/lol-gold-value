import type { ItemModel } from '../types.ts';

// Boots of Swiftness (3009) - boots, 1000 g
// Stats: moveSpeedFlat 55, slowResistPercent 25
// Item limit groups: Boots (with Chainlaced Crushers, Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Spellslinger's Shoes, Ionian Boots of Lucidity, Armored Advance, …); BootsWithoutActives (with Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Ionian Boots of Lucidity, Boots, Berserker's Greaves, Sorcerer's Shoes)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3009#0 Fleetfooted: Reduce the effectiveness of Slows by 25%.
//       SlowResistTooltip (constant) value: 25
//   hidden values: {"FeatsMS":5}

const model: ItemModel = {
  itemId: 3009,
  name: 'Boots of Swiftness',
  reviewedPatch: '16.23.1',
  textHash: '94ea95bd5cbc',
  passives: [
    {
      ref: '3009#0', name: 'Fleetfooted', kind: 'passive',
      effects: [
        { id: 'slow-resist', label: '25% slow resist', grade: 'C', type: 'ignored', reason: 'Already in the stat block as slowResistPercent 25; the engine values it there (as an estimate line), so it is not repeated here.' },
      ],
    },
  ],
};

export default model;
