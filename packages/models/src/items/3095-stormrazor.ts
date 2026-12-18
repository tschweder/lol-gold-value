import type { ItemModel } from '../types.ts';

// Stormrazor (3095) - legendary, 3200 g
// Stats: attackDamage 50, attackSpeedPercent 25, critChancePercent 25
//
// Passive texts and bin values (data/research/sr-items.json):
//   3095#0 Energized: Moving and Attacking generates an Energized Attack.
//   3095#1 Bolt: Your Energized Attack applies 100 bonus magic damage and grants 45% Movement Speed for 1.5 seconds.
//       TotalProcDamage (calculation) flat: 100
//       BuffStrength (constant) value: 45, raw: 0.45, displayMultiplier: 100
//       BuffDuration (constant) value: 1.5

const model: ItemModel = {
  itemId: 3095,
  name: 'Stormrazor',
  reviewedPatch: '16.23.1',
  textHash: '09951f3f19e8',
  tunables: {
    boltSpeedUptime: { label: 'Bolt move speed uptime', default: 0.3, min: 0, max: 0.6, step: 0.05, unit: 'share of fight', help: '45% move speed for 1.5 s after each Energized attack. A marksman gets about two of them in a 10 s fight (one charged at the start, one more from attacking and moving): 3 s of 10.' },
  },
  passives: [
    {
      ref: '3095#0', name: 'Energized', kind: 'passive',
      effects: [
        { id: 'energized', label: 'Moving and attacking charges an Energized attack', grade: 'B', type: 'ignored', reason: 'Counted inside Bolt: its trigger is the Energized charge rate (6 stacks per attack, 1 per 24 units moved, 100 for a proc).' },
      ],
    },
    {
      ref: '3095#1', name: 'Bolt', kind: 'passive',
      effects: [
        {
          id: 'bolt', label: 'Energized attack: 100 magic damage', grade: 'B', type: 'damage', damageType: 'magic',
          amount: { base: 100 },
          trigger: { kind: 'energized' },
          sourceKeys: ['TotalProcDamage'],
        },
        {
          id: 'bolt-speed', label: 'Energized attack: 45% move speed for 1.5 s', grade: 'B', type: 'stat',
          stats: { moveSpeedPercent: 45 }, uptime: { $t: 'boltSpeedUptime' },
          notes: 'In-combat move speed convention: the permanent move speed price x the share of the fight it is active x 0.5 (a burst inside a fight gives no map movement; the same factor as the slow yardstick). The uptime is a tunable and does not follow the proc count the damage line uses.',
          sourceKeys: ['BuffStrength', 'BuffDuration'],
          combatOnly: true,
        },
      ],
    },
  ],
};

export default model;
