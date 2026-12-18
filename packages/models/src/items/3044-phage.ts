import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Phage (3044) - epic, 1100 g
// Stats: health 200, attackDamage 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   3044#0 Rage: Attacking grants 20 (melee) / 10 (ranged) Move Speed for 2 seconds.
//       MSBonusSplit (calculation) flat: 20, ranged{flat: 10}
//       MoveSpeedDuration (constant) value: 2

const model: ItemModel = {
  itemId: 3044,
  name: 'Phage',
  reviewedPatch: '16.23.1',
  textHash: '508bb4629d62',
  tunables: {
    rageUptime: { label: 'Rage uptime', default: 0.7, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the fight within 2 s of your last basic attack.' },
  },
  referenceUsers: HINT.fighter,
  passives: [
    {
      ref: '3044#0', name: 'Rage', kind: 'passive', uniqueGroup: 'Rage',
      effects: [
        {
          id: 'move-speed', label: 'Move speed after attacking', grade: 'B', type: 'stat',
          stats: { moveSpeedFlat: { base: 20, ranged: 10 } }, uptime: { $t: 'rageUptime' },
          sourceKeys: ['MSBonusSplit', 'MoveSpeedDuration'],
          combatOnly: true,
        },
      ],
    },
  ],
};

export default model;
