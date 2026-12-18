import type { ItemModel } from '../types.ts';

// Crimson Lucidity (3171) - boots, 900 g
// Stats: abilityHaste 20, moveSpeedFlat 45
// Item limit groups: Boots (with Chainlaced Crushers, Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Spellslinger's Shoes, Ionian Boots of Lucidity, Armored Advance, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3171#0 Ionian Insight: Gain 20 Summoner Spell Haste.
//       SummonerHaste (constant) value: 20
//   3171#1 Noxian Haste: Empowering or protecting allies with abilities, dealing damage to enemy Champions with abilities, or casting a Summoner Spell grants 10% (melee) / 8% (ranged) Move Speed for 4 seconds. / Noxian Haste can only be triggered once per Ability cast.
//       MSAmount (calculation) flat: 10, unit: "percent", ranged{flat: 8, unit: "percent"}
//       Duration (constant) value: 4

const model: ItemModel = {
  itemId: 3171,
  name: 'Crimson Lucidity',
  reviewedPatch: '16.23.1',
  textHash: 'c25ef72354c9',
  tunables: {
    hasteUptime: { label: 'Noxian Haste uptime', default: 0.7, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: '4 s after every ability that touches a champion: most of a fight for a champion who casts, like other buffs that attacking or casting keeps up (0.7).' },
  },
  passives: [
    {
      ref: '3171#0', name: 'Ionian Insight', kind: 'passive',
      effects: [
        { id: 'summoner-haste', label: '20 summoner spell haste', grade: 'C', type: 'stat', stats: { summonerSpellHaste: 20 }, uptime: 1, sourceKeys: ['SummonerHaste'],
          notes: 'Summoner spell haste has no wiki price and no item sells it alone; it is priced by estimate (see stat-values.json).' },
      ],
    },
    {
      ref: '3171#1', name: 'Noxian Haste', kind: 'passive',
      effects: [
        {
          id: 'move-speed', label: '10% / 8% move speed for 4 s after using abilities on champions', grade: 'B', type: 'stat',
          stats: { moveSpeedPercent: { base: 10, ranged: 8 } }, uptime: { $t: 'hasteUptime' },
          notes: 'Triggered by damaging enemy champions with abilities, by healing, shielding or buffing allies, and by summoner spells; once per ability cast. In-combat move speed convention: the permanent move speed price x the share of the fight it is active x 0.5 (a burst inside a fight gives no map movement; the same factor as the slow yardstick).',
          sourceKeys: ['MSAmount', 'Duration'],
          combatOnly: true,
        },
      ],
    },
  ],
  modelNotes: 'Tier-3 boots: a free upgrade of Ionian Boots of Lucidity after the mid lane role quest (combine cost 0; the 900 g shown is what the tier-2 boots cost). Over the tier-2 boots it adds 10 ability haste (in the stat block), 10 more summoner spell haste and Noxian Haste, at no gold cost.',
};

export default model;
