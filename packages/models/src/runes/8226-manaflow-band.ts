import type { RuneModel } from '../types.ts';

// Manaflow Band (8226) - Sorcery, row 1, cooldown 15 s
//
// Text (data/generated/runes.json):
//   Hitting an enemy champion with an ability permanently increases your maximum mana by 25, up to 250 mana.
//   After reaching 250 bonus mana, restore 1% of your missing mana every 5 seconds.
//   Cooldown: 15 seconds
//
// Bin values:
//   {2f748280} (constant) value: 0.1
//   Cooldown (constant) value: 15
//   {2cde474e} (constant) value: 0.4
//   ManaIncrease (constant) value: 25
//   MaxManaIncrease (constant) value: 250
//   PercentManaRestore (constant) value: 0.01
//   PercentManaRestoreCooldown (constant) value: 5
//
// End-of-game stats: var1 = Total bonus mana (other); var2 = Total mana restored (other)

const model: RuneModel = {
  runeId: 8226,
  name: 'Manaflow Band',
  reviewedPatch: '16.23.1',
  textHash: 'db881d6ac715',
  tunables: {
    manaflowPace: { label: 'Manaflow Band stacks compared with the typical pace', default: 1, min: 0.4, max: 1, step: 0.05, unit: 'share', help: 'The bonus mana by level assumes one 25-mana stack per level from level 2 (one ability hit on a champion every 15 s cooldown in lane, about one per minute): 125 at level 6, full 250 from level 11. Lower it if you rarely hit champions early.' },
    manaflowFull: { label: 'Band complete (mana restore active)', default: 1, byStage: { early: 0, mid: 1, late: 1, full: 1 }, min: 0, max: 1, step: 0.05, unit: 'share of time', help: 'The restore starts once the band holds 250 mana: from level 11 at the typical pace, so 0 in the early stage and 1 from mid game on.' },
    missingMana: { label: 'Average missing mana', default: 0.4, min: 0, max: 1, step: 0.05, unit: 'share of max mana', help: 'The restore is 1% of missing mana every 5 s. 0.4 = you are usually 40% below full.' },
  },
  effects: [
    {
      id: 'mana', label: '25 maximum mana per ability hit on a champion, up to 250', grade: 'B', type: 'stat',
      requires: { usesMana: true },
      stats: { mana: { base: [0, 25, 50, 75, 100, 125, 150, 175, 200, 225, 250, 250, 250, 250, 250, 250, 250, 250], scale: { $t: 'manaflowPace' } } }, uptime: 1,
      notes: 'The stacks grow over the game, so the amount follows the holder\'s level (the scenario stage) instead of one number. Nothing for champions without mana.',
      sourceKeys: ['ManaIncrease', 'MaxManaIncrease', 'Cooldown'],
    },
    {
      id: 'restore', label: 'At 250 bonus mana: restore 1% of missing mana every 5 s', grade: 'B', type: 'resource',
      requires: { usesMana: true },
      manaRestore: { ratios: [{ stat: 'maxMana', coeff: 0.002 }], scale: { $t: 'missingMana' } },
      trigger: { kind: 'perSecond', uptime: { $t: 'manaflowFull' } },
      notes: '1% every 5 s = 0.2% of missing mana per second; missing mana = maximum mana × the average missing share. Runs between fights too.',
      sourceKeys: ['PercentManaRestore', 'PercentManaRestoreCooldown'],
    },
  ],
  modelNotes: 'Two unnamed bin constants (0.1 and 0.4) appear neither in the tooltip nor on the wiki and are not used.',
};

export default model;
