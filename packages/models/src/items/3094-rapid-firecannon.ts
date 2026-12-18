import type { ItemModel } from '../types.ts';

// Rapid Firecannon (3094) - legendary, 2650 g
// Stats: attackSpeedPercent 35, critChancePercent 25, moveSpeedPercent 4
//
// Passive texts and bin values (data/research/sr-items.json):
//   3094#0 Sharpshooter: Your Energized Attack deals 40 bonus magic damage and gains 35% bonus Attack Range.
//       BonusDamage (constant) value: 40
//       RangePercentIncrease (constant) value: 35, raw: 0.35, displayMultiplier: 100
//   hidden values: {"MaxRangeIncrease":150}

const model: ItemModel = {
  itemId: 3094,
  name: 'Rapid Firecannon',
  reviewedPatch: '16.23.1',
  textHash: 'f7526cf0dcc8',
  tunables: {
    rangeGold: { label: 'Value of the long-range Energized attack', default: 200, min: 0, max: 800, step: 25, unit: 'g', help: 'Judgment call. Your Energized attack reaches 35% further (at most 150 units); see the rationale on the effect.' },
  },
  passives: [
    {
      ref: '3094#0', name: 'Sharpshooter', kind: 'passive',
      effects: [
        {
          id: 'damage', label: 'Energized attack: 40 magic damage', grade: 'B', type: 'damage', damageType: 'magic',
          amount: { base: 40 },
          trigger: { kind: 'energized' },
          sourceKeys: ['BonusDamage'],
        },
        {
          id: 'range', label: 'Energized attack: +35% attack range (max 150)', grade: 'C', type: 'utility', kind: 'range', appliesTo: 'ranged', estimateGold: { $t: 'rangeGold' },
          rationale: 'Range has no gold price. The charged attack lets a marksman open a fight, or hit a retreating target, from 150 units further away: an attack that would otherwise not happen, or would cost a step into enemy range. One basic attack is about 8% of a marksman\'s damage in the model fight, about 580 g at 73 g per 1% of damage. Counted at about a third of that, because most charged attacks land on targets already in normal range: 200 g. Melee champions gain only about 50 units and are counted at zero.',
          sourceKeys: ['RangePercentIncrease', 'MaxRangeIncrease'],
        },
      ],
    },
  ],
  modelNotes: 'Poke and siege value of the range (hitting towers and champions from outside their range between fights) is outside the fight model.',
};

export default model;
