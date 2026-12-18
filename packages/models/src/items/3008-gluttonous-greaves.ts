import type { ItemModel } from '../types.ts';

// Gluttonous Greaves (3008) - boots, 1100 g
// Stats: moveSpeedFlat 45, omnivampPercent 4
// Item limit groups: BootsWithoutActives (with Plated Steelcaps, Immortal Path, Mercury's Treads, Ionian Boots of Lucidity, Boots of Swiftness, Boots, Berserker's Greaves, Sorcerer's Shoes); Boots (with Chainlaced Crushers, Plated Steelcaps, Immortal Path, Mercury's Treads, Spellslinger's Shoes, Ionian Boots of Lucidity, Armored Advance, Crimson Lucidity, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3008#0 Slay: Gain 0.6% Omnivamp on Champion takedown, stacking up to 10 times.
//       OmnivampOnTakedown (constant) value: 0.6, raw: 0.006, displayMultiplier: 100
//       MaxStacks (constant) value: 10

const model: ItemModel = {
  itemId: 3008,
  name: 'Gluttonous Greaves',
  reviewedPatch: '16.23.1',
  textHash: '8a2753bc1d79',
  tunables: {
    averageSlay: { label: 'Average Slay stacks', default: 6, min: 0, max: 10, step: 1, unit: 'stacks', help: 'Average stacks while you own the boots. One stack per champion takedown, never lost, cap 10; 6 means you reach the cap about halfway through the time you hold them.' },
  },
  passives: [
    {
      ref: '3008#0', name: 'Slay', kind: 'passive', uniqueGroup: 'Slay',
      effects: [
        {
          id: 'omnivamp-stacks', label: '0.6% omnivamp per takedown, up to 6%', grade: 'B', type: 'stat',
          stats: { omnivampPercent: 0.6 }, uptime: 1, stacks: { max: 10, average: { $t: 'averageSlay' } },
          notes: 'The wiki prices omnivamp from these boots at full stacks (10% for the 560 g that is not move speed); the 4% in the stat block is counted there, this line is the stacks.',
          sourceKeys: ['OmnivampOnTakedown', 'MaxStacks'],
        },
      ],
    },
  ],
  modelNotes: 'The stacks are a bet on takedowns; the tunable is the bet. If you finish the mid lane quest these boots upgrade to Immortal Path for free (separate row).',
};

export default model;
