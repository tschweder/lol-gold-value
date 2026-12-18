import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Hubris (6697) - legendary, 2800 g
// Stats: attackDamage 55, abilityHaste 10, lethality 18
//
// Passive texts and bin values (data/research/sr-items.json):
//   6697#0 Eminence: When a champion that you damaged within 3 seconds dies, gain 15 (melee) / 10.005 (ranged) Attack Damage plus 3 (melee) / 2.001 (ranged) per champion killed for 90 seconds.
//       TakedownWindow (constant) value: 3
//       BaseADBonus (calculation) flat: 15, ranged{flat: 10.005}
//       ADPerStatue (calculation) flat: 3, ranged{flat: 2.001}
//       BuffDuration (constant) value: 90
//   hidden values: {"LethalityAmount":18,"MSDuration":3,"MinHealthThreshold":0.3,"SpellMaxAmp":0,"SpeedAmount":0.3,"BonusLethality":15}

const model: ItemModel = {
  itemId: 6697,
  name: 'Hubris',
  reviewedPatch: '16.23.1',
  textHash: 'b9f1b432c636',
  tunables: {
    eminenceUptime: { label: 'Eminence uptime', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of your fighting time with the buff. It lasts 90 s after a takedown and is lost on death. 0.6 = you carry it into most fights from the previous one, or earn it part-way through.' },
    eminenceStacks: { label: 'Average Eminence stacks', default: 4, min: 0, max: 20, step: 1, unit: 'stacks', help: 'Permanent stacks from champions killed, averaged over the time you own the item. Each adds 3 (melee) / 2 (ranged) AD to the buff. There is no cap in the game; 20 is only the end of the slider.' },
  },
  referenceUsers: HINT.adAssassin,
  passives: [
    {
      ref: '6697#0', name: 'Eminence', kind: 'passive',
      effects: [
        {
          id: 'ad-base', label: 'Takedown: 15 (melee) / 10 (ranged) AD for 90 s', grade: 'B', type: 'stat',
          stats: { attackDamage: { base: 15, ranged: 10.005 } }, uptime: { $t: 'eminenceUptime' },
          sourceKeys: ['BaseADBonus', 'BuffDuration', 'TakedownWindow'],
        },
        {
          id: 'ad-stacks', label: '+3 (melee) / 2 (ranged) AD per stack while the buff is up', grade: 'B', type: 'stat',
          stats: { attackDamage: { base: 3, ranged: 2.001 } }, uptime: { $t: 'eminenceUptime' },
          stacks: { max: 20, average: { $t: 'eminenceStacks' } },
          notes: 'The tooltip says "per champion killed"; the wiki says every takedown adds a permanent stack. The stack count is a tunable either way.',
          sourceKeys: ['ADPerStatue'],
        },
      ],
    },
  ],
  modelNotes: 'The game files still carry values from older versions of the passive (move speed, bonus lethality, a health threshold) that the current tooltip does not use; they are not modelled.',
};

export default model;
