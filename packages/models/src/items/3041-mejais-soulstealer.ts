import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Mejai's Soulstealer (3041) - legendary, 1500 g
// Stats: health 100, abilityPower 20
// Item limit groups: Glory (with Dark Seal)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3041#0 Glory: Takedowns grant Glory, up to 25. 10 Glory is lost on death. / Gain 5 Ability Power per Glory and 10% Move Speed at 10 or higher Glory.
//       MaxGloryStacks (constant) value: 25
//       GloryLossOnDeath (constant) value: 10
//       APPerGlory (constant) value: 5
//       MoveSpeedMod (constant) value: 10, raw: 0.1, displayMultiplier: 100
//       GloryThreshold (constant) value: 10
//   hidden values: {"GloryOnKill":4,"GloryOnAssist":2}

const model: ItemModel = {
  itemId: 3041,
  name: "Mejai's Soulstealer",
  reviewedPatch: '16.23.1',
  textHash: 'df1834213cd3',
  tunables: {
    averageGlory: { label: 'Average Glory stacks', default: 10, min: 0, max: 25, step: 1, unit: 'stacks', help: 'Average stacks while you own the item. +4 per kill, +2 per assist, −10 on death, cap 25. 10 is a game that goes reasonably well.' },
    speedUptime: { label: 'Time at 10 or more Glory', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share of time', help: 'Share of the time you hold at least 10 stacks (10% move speed).' },
  },
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '3041#0', name: 'Glory', kind: 'passive', uniqueGroup: 'Glory',
      effects: [
        { id: 'ap-stacks', label: '5 ability power per Glory', grade: 'B', type: 'stat', stats: { abilityPower: 5 }, uptime: 1, stacks: { max: 25, average: { $t: 'averageGlory' } }, sourceKeys: ['APPerGlory', 'MaxGloryStacks', 'GloryLossOnDeath'] },
        { id: 'move-speed', label: '10% move speed at 10+ Glory', grade: 'B', type: 'stat', stats: { moveSpeedPercent: 10 }, uptime: { $t: 'speedUptime' }, sourceKeys: ['MoveSpeedMod', 'GloryThreshold'] },
      ],
    },
  ],
  modelNotes: 'The value is entirely a bet on your stack count; both tunables are the bet.',
};

export default model;
