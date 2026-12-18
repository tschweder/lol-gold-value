import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Cosmic Drive (4629) - legendary, 3000 g
// Stats: health 350, abilityPower 70, abilityHaste 25, moveSpeedPercent 4
//
// Passive texts and bin values (data/research/sr-items.json):
//   4629#0 Spelldance: Dealing magic or true damage to champions grants 20 Move Speed for 4 seconds.
//       MovespeedAmount (calculation) flat: 20
//       StackDuration (constant) value: 4
//   hidden values: {"MaxStacks":3,"MovespeedToGrant":40,"MaxMovespeedTooltip":0.15,"ItemCooldown":10}

const model: ItemModel = {
  itemId: 4629,
  name: 'Cosmic Drive',
  reviewedPatch: '16.23.1',
  textHash: 'c9c3b5f404dc',
  tunables: {
    spelldanceUptime: { label: 'Spelldance uptime', default: 0.8, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the fight within 4 s of your last magic or true damage to a champion. Anyone who keeps casting holds it for nearly the whole fight.' },
  },
  referenceUsers: HINT.apBruiser,
  passives: [
    {
      ref: '4629#0', name: 'Spelldance', kind: 'passive',
      effects: [
        {
          id: 'move-speed', label: '20 move speed for 4 s after magic or true damage', grade: 'B', type: 'stat',
          stats: { moveSpeedFlat: 20 }, uptime: { $t: 'spelldanceUptime' },
          notes: 'In-combat move speed convention: the permanent move speed price x the share of the fight it is active x 0.5 (a burst inside a fight gives no map movement; the same factor as the slow yardstick).',
          sourceKeys: ['MovespeedAmount', 'StackDuration'],
          combatOnly: true,
        },
      ],
    },
  ],
  modelNotes: 'The hidden bin values (MaxStacks 3, MovespeedToGrant 40, ItemCooldown 10) do not match the current tooltip or wiki (a flat 20 move speed, no stacks) and look like leftovers from an older version; they are not used.',
};

export default model;
