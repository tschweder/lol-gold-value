import type { RuneModel } from '../types.ts';

// Hextech Flashtraption (8306) - Inspiration, row 1, cooldown 20 s
//
// Text (data/generated/runes.json):
//   While Flash is on cooldown it is replaced by Hexflash.
//   Hexflash: Channel for 2s to blink to a new location.
//   Cooldown: 20s. Goes on a 10s cooldown when you enter champion combat.
//
// Bin values:
//   ChannelDuration (constant) value: 2
//   {c85ef93c} (constant) value: 10
//   CooldownTime (constant) value: 20
//   ChampionCombatCooldown (constant) value: 10
//   MinimumChannelDuration (constant) value: 1
//   {d6487c09} (constant) value: 0.5
//
// End-of-game stats: var1 = Times Hexflashed (stacks)

const model: RuneModel = {
  runeId: 8306,
  name: 'Hextech Flashtraption',
  reviewedPatch: '16.23.1',
  textHash: 'e60e7a1c0201',
  tunables: {
    hexflashGold: { label: 'Value of Hexflash', default: 80, min: 0, max: 400, step: 10, unit: 'g', help: 'Judgment call; see the rationale.' },
  },
  effects: [
    {
      id: 'hexflash', label: 'While Flash is down: Hexflash, a 2 s channel then a blink (20 s cooldown, 10 s when champion combat interrupts it)', grade: 'C', type: 'utility', kind: 'mobility',
      estimateGold: { $t: 'hexflashGold' },
      rationale: 'Usable only out of champion combat (it goes on a 10 s cooldown when combat starts) and after a 1 to 2 s channel at zero speed, so it is a repositioning and engage-from-fog tool, not an escape. Measured as distance: a blink of a few hundred units every 20 s while Flash is down (about 70% of the time) is worth less than the walking lost to the channel would suggest on open ground, and its value is crossing walls; counted at about 80 g, a quarter of the price of 25 permanent move speed (300 g).',
      sourceKeys: ['ChannelDuration', 'CooldownTime', 'ChampionCombatCooldown', 'MinimumChannelDuration'],
    },
  ],
};

export default model;
