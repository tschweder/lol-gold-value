import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Black Cleaver (3071) - legendary, 3000 g
// Stats: health 400, attackDamage 45, abilityHaste 20
// Item limit groups: LastWhisper (with Terminus, Mortal Reminder, Last Whisper, Lord Dominik's Regards, Serylda's Grudge)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3071#0 Carve: Dealing physical damage to champions reduces the target's Armor by 6% for 6 seconds. (stacks 5 times).
//       ShredPerStack (constant) value: 6, raw: 0.06, displayMultiplier: 100
//       DebuffDuration (constant) value: 6
//       MaxStacks (constant) value: 5
//   3071#1 Fervor: Dealing physical damage grants 20 (melee) / 10 (ranged) Move Speed for 2 seconds.
//       MSBonusSplit (calculation) flat: 20, ranged{flat: 10}
//       MoveSpeedDuration (constant) value: 2
//   hidden values: {"InternalCD":0.01}

const model: ItemModel = {
  itemId: 3071,
  name: 'Black Cleaver',
  reviewedPatch: '16.23.1',
  textHash: '02d5e5d177f1',
  tunables: {
    carveShred: { label: 'Armor reduction at full Carve stacks', default: 30, min: 0, max: 30, step: 6, unit: '%', help: '6% per stack, 5 stacks, each lasting 6 s. The engine ramps it with your own physical hits in the fight; lower this only to model a target that is not held for the whole fight.' },
    fervorUptime: { label: 'Fervor uptime', default: 0.7, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the fight within 2 s of your last physical damage.' },
  },
  referenceUsers: HINT.fighter,
  passives: [
    {
      ref: '3071#0', name: 'Carve', kind: 'passive',
      effects: [
        {
          id: 'shred', label: 'Armor reduction, 6% per stack up to 30%', grade: 'B', type: 'penetration', kind: 'armorShredPercent',
          amount: { $t: 'carveShred' }, uptime: 1, sharedWithAllies: true, ramp: { stacks: 5, hits: 'physicalHits' },
          notes: 'One stack (6%) per instance of physical damage, five stacks. The average reduction follows the holder\'s own hit count (ramp): each hit benefits from the stacks applied before it, so a champion with 11 physical hits in the fight averages 77% of the full 30%, one with 5 hits half of it. The reduction also helps allies hitting the same target.',
          sourceKeys: ['ShredPerStack', 'MaxStacks', 'DebuffDuration'],
        },
      ],
    },
    {
      ref: '3071#1', name: 'Fervor', kind: 'passive',
      effects: [
        { id: 'move-speed', label: 'Move speed after dealing physical damage', grade: 'B', type: 'stat', stats: { moveSpeedFlat: { base: 20, ranged: 10 } }, uptime: { $t: 'fervorUptime' }, sourceKeys: ['MSBonusSplit', 'MoveSpeedDuration'], combatOnly: true },
      ],
    },
  ],
};

export default model;
