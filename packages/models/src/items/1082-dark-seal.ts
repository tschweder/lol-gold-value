import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Dark Seal (1082) - starter, 350 g
// Stats: health 50, abilityPower 15
// Item limit groups: Glory (with Mejai's Soulstealer)
//
// Passive texts and bin values (data/research/sr-items.json):
//   1082#0 Glory: Takedowns grant Glory, up to 10. 5 Glory is lost on death. / Gain 4 Ability Power per Glory.
//       MaxGloryStacks (constant) value: 10
//       GloryLossOnDeath (constant) value: 5
//       APPerGlory (constant) value: 4
//   hidden values: {"GloryOnKill":2,"GloryOnAssist":1}

const model: ItemModel = {
  itemId: 1082,
  name: 'Dark Seal',
  reviewedPatch: '16.23.1',
  textHash: 'b30cfb265e16',
  tunables: {
    averageGlory: { label: 'Average Glory stacks', default: 3, min: 0, max: 10, step: 1, unit: 'stacks', help: 'Average stacks while you own the item. +2 per kill, +1 per assist, -5 on death, cap 10. 3 is an ordinary lane: a kill or two, an assist, sometimes a death.' },
  },
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '1082#0', name: 'Glory', kind: 'passive', uniqueGroup: 'Glory',
      effects: [
        {
          id: 'ap-stacks', label: '4 ability power per Glory', grade: 'B', type: 'stat', stats: { abilityPower: 4 }, uptime: 1,
          stacks: { max: 10, average: { $t: 'averageGlory' } },
          notes: 'The stacking rules (2 per kill, 1 per assist, 5 lost on death) are inside the average.',
          sourceKeys: ['APPerGlory', 'MaxGloryStacks', 'GloryLossOnDeath', 'GloryOnKill', 'GloryOnAssist'],
        },
      ],
    },
  ],
  modelNotes: "The value is entirely a bet on your stack count; the tunable is the bet. Stacks carry over into Mejai's Soulstealer; that option is not credited here.",
};

export default model;
