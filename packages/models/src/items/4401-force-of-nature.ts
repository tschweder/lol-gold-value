import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Force of Nature (4401) - legendary, 2800 g
// Stats: health 400, magicResist 55, moveSpeedPercent 4
//
// Passive texts and bin values (data/research/sr-items.json):
//   4401#0 Steadfast: Gain 70 Magic Resist and 6% bonus Move Speed after taking magic damage from Champions 8 times.
//       BonusMagicResist (constant) value: 70
//       MoveSpeed (constant) value: 6, raw: 0.06, displayMultiplier: 100
//       MaxStacks (constant) value: 8
//   hidden values: {"BuffDuration":7,"ImmobilizeStacks":2,"DamageReduction":0,"StackRefreshTimer":1}

const model: ItemModel = {
  itemId: 4401,
  name: 'Force of Nature',
  reviewedPatch: '16.23.1',
  textHash: 'f19aafa38f49',
  tunables: {
    steadfastUptime: { label: 'Share of the fight at 8 Steadfast stacks', default: 0.45, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'One stack per instance of magic damage from a champion (at most one per second per spell), two when you are immobilised; stacks last 7 s. Against two or more magic damage dealers you are at 8 stacks after 3 to 5 s (0.5 to 0.7). Against one mage or a mostly physical team you rarely get there (0 to 0.2).' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '4401#0', name: 'Steadfast', kind: 'passive',
      effects: [
        {
          id: 'steadfast', label: 'At 8 stacks: 70 magic resist and 6% move speed', grade: 'B', type: 'stat',
          stats: { magicResist: 70, moveSpeedPercent: 6 }, uptime: { $t: 'steadfastUptime' },
          notes: 'Nothing is granted below 8 stacks. The magic resist is priced in full for its uptime; the move speed by the in-combat convention (permanent price x share of the fight x 0.5).',
          sourceKeys: ['BonusMagicResist', 'MoveSpeed', 'MaxStacks', 'BuffDuration', 'ImmobilizeStacks', 'StackRefreshTimer'],
          combatOnly: true,
        },
      ],
    },
  ],
  modelNotes: 'The stacking speed is not derived from the scenario\'s magic damage share; the uptime tunable carries it.',
};

export default model;
