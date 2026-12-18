import type { ItemModel } from '../types.ts';

// Ionian Boots of Lucidity (3158) - boots, 900 g
// Stats: abilityHaste 10, moveSpeedFlat 45
// Item limit groups: Boots (with Chainlaced Crushers, Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Spellslinger's Shoes, Armored Advance, Crimson Lucidity, …); BootsWithoutActives (with Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Boots of Swiftness, Boots, Berserker's Greaves, Sorcerer's Shoes)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3158#0 Ionian Insight: Gain 10 Summoner Spell Haste.
//       SummonerHaste (constant) value: 10
//   hidden values: {"FeatsHaste":5}

const model: ItemModel = {
  itemId: 3158,
  name: 'Ionian Boots of Lucidity',
  reviewedPatch: '16.23.1',
  textHash: '38be4e6adb25',
  passives: [
    {
      ref: '3158#0', name: 'Ionian Insight', kind: 'passive',
      effects: [
        { id: 'summoner-haste', label: '10 summoner spell haste', grade: 'C', type: 'stat', stats: { summonerSpellHaste: 10 }, uptime: 1, sourceKeys: ['SummonerHaste'],
          notes: 'Summoner spell haste has no wiki price and no item sells it alone; it is priced by estimate (see stat-values.json).' },
      ],
    },
  ],
};

export default model;
