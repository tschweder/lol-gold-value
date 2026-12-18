import type { ItemModel } from '../types.ts';

// Immortal Path (3168) - boots, 1100 g
// Stats: moveSpeedFlat 45, omnivampPercent 4
// Item limit groups: BootsWithoutActives (with Gluttonous Greaves, Plated Steelcaps, Mercury's Treads, Ionian Boots of Lucidity, Boots of Swiftness, Boots, Berserker's Greaves, Sorcerer's Shoes); Boots (with Chainlaced Crushers, Gluttonous Greaves, Plated Steelcaps, Mercury's Treads, Spellslinger's Shoes, Ionian Boots of Lucidity, Armored Advance, Crimson Lucidity, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3168#0 Slay: Gain 0.6% Omnivamp on Champion takedown, stacking up to 10 times.
//       OmnivampOnTakedown (constant) value: 0.6, raw: 0.006, displayMultiplier: 100
//       MaxStacks (constant) value: 10
//   3168#1 Now and Forever: While above half Health, deal 4% increased damage. / While below half Health, gain 12% increased healing, shielding, and regeneration.
//       DamageMod (constant) value: 4, raw: 0.04, displayMultiplier: 100
//       HealingMod (constant) value: 12, raw: 0.12, displayMultiplier: 100

const model: ItemModel = {
  itemId: 3168,
  name: 'Immortal Path',
  reviewedPatch: '16.23.1',
  textHash: '82d892393d57',
  tunables: {
    averageSlay: { label: 'Average Slay stacks', default: 6, min: 0, max: 10, step: 1, unit: 'stacks', help: 'Average stacks while you own the boots. One stack per champion takedown, never lost, cap 10; 6 means you reach the cap about halfway through the time you hold them.' },
    aboveHalfUptime: { label: 'Share of your damage dealt above half health', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of your fight damage dealt while you are above 50% health. Should add up to 1 with the below-half share.' },
    belowHalfUptime: { label: 'Share of the time below half health', default: 0.4, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of a fight you spend below 50% health (when the healing bonus is on). Should add up to 1 with the above-half share.' },
  },
  passives: [
    {
      ref: '3168#0', name: 'Slay', kind: 'passive', uniqueGroup: 'Slay',
      effects: [
        {
          id: 'omnivamp-stacks', label: '0.6% omnivamp per takedown, up to 6%', grade: 'B', type: 'stat',
          stats: { omnivampPercent: 0.6 }, uptime: 1, stacks: { max: 10, average: { $t: 'averageSlay' } },
          notes: 'The 4% in the stat block is counted there; this line is the stacks.',
          sourceKeys: ['OmnivampOnTakedown', 'MaxStacks'],
        },
      ],
    },
    {
      ref: '3168#1', name: 'Now and Forever', kind: 'passive',
      effects: [
        {
          id: 'damage-above-half', label: '4% more damage while above half health', grade: 'B', type: 'damageAmp',
          percent: 4, appliesTo: 'all', uptime: { $t: 'aboveHalfUptime' },
          sourceKeys: ['DamageMod'],
        },
        {
          id: 'omnivamp-below-half', label: 'Below half health: 12% more omnivamp', grade: 'B', type: 'statAmp',
          stat: 'omnivampPercent', percent: 12, scope: 'total', uptime: { $t: 'belowHalfUptime' },
          notes: 'The game applies the healing bonus to omnivamp and life steal by raising the stat itself by 12% (wiki). Valued alone this only sees the 4% omnivamp of the boots; in a build it sees all the omnivamp you own.',
          sourceKeys: ['HealingMod'],
        },
        {
          id: 'life-steal-below-half', label: 'Below half health: 12% more life steal', grade: 'B', type: 'statAmp',
          stat: 'lifeStealPercent', percent: 12, scope: 'total', uptime: { $t: 'belowHalfUptime' },
          notes: 'Same rule as the omnivamp line; nothing unless you own life steal.',
          sourceKeys: ['HealingMod'],
        },
        {
          id: 'regen-below-half', label: 'Below half health: 12% more health regeneration', grade: 'B', type: 'stat',
          stats: { baseHealthRegenPercent: 12 }, uptime: { $t: 'belowHalfUptime' },
          notes: 'Adds to other health regeneration bonuses (wiki). NOT modelled: the 12% on heals and shields from your own abilities and from allies. The schema has no "healing received" amplifier, and entering it as heal and shield power would wrongly raise the heals you give to allies. For champions with large self-heals (Aatrox, Vladimir, Sylas, Warwick, Briar) that missing part is the main value of this line, so the passive is undervalued for them.',
          sourceKeys: ['HealingMod'],
        },
      ],
    },
  ],
  modelNotes: 'Tier-3 boots: a free upgrade of Gluttonous Greaves after the mid lane role quest (combine cost 0; the 1100 g shown is what the tier-2 boots cost). Over the tier-2 boots it adds only Now and Forever, so that passive is the whole value of the upgrade, at no gold cost. Of the healing half only the omnivamp, life steal and health regeneration parts are valued; the 12% on ability heals and on shields is not (schema gap), which undervalues the boots on self-healing champions.',
};

export default model;
