import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Dead Man's Plate (3742) - legendary, 2900 g
// Stats: health 350, armor 55, moveSpeedPercent 4, slowResistPercent 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   3742#0 Shipwrecker: While moving, build up to 20 bonus Move Speed. Your next Attack discharges built up Move Speed to deal up to 40 + 1 x attackDamage:base bonus physical damage.
//       MaxMovementSpeed (constant) value: 20
//       MaxDamageCalc (calculation) flat: 40, ratios: [{"per":"attackDamage:base","coefficient":1}]
//   3742#1 Unsinkable: Reduce the effectiveness of Slows by 15%.
//       SlowResistTooltip (constant) value: 15, raw: 0.15, displayMultiplier: 100
//   hidden values: {"MaxStacks":100,"MaxStackSlowAmount":0,"MaxStackSlowDuration":0,"DurationToMaxStack":4}

const model: ItemModel = {
  itemId: 3742,
  name: "Dead Man's Plate",
  reviewedPatch: '16.23.1',
  textHash: '304ec940708a',
  tunables: {
    momentumAverage: { label: 'Average share of the 20 move speed', default: 0.7, min: 0, max: 1, step: 0.05, unit: 'share of time', help: 'Momentum is full after about 4 s of moving and is spent by your next basic attack. Walking around the map you are at 20; while attacking you are near 0.' },
    chargedHits: { label: 'Full-charge hits per fight', default: 2, min: 0, max: 4, step: 0.25, unit: 'hits', help: 'Full-charge equivalents discharged per fight. The opening attack is fully charged (1); moving about half the time between attacks rebuilds roughly one more full charge over a 10 s fight, spread over several weaker hits.' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '3742#0', name: 'Shipwrecker', kind: 'passive',
      effects: [
        {
          id: 'momentum-speed', label: 'Up to 20 move speed while moving', grade: 'B', type: 'stat',
          stats: { moveSpeedFlat: 20 }, uptime: { $t: 'momentumAverage' },
          sourceKeys: ['MaxMovementSpeed', 'MaxStacks', 'DurationToMaxStack'],
        },
        {
          id: 'discharge', label: 'Charged attack: up to 40 (+100% base AD) physical damage', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { base: 40, ratios: [{ stat: 'baseAd', coeff: 1 }] },
          trigger: { kind: 'oncePerFight', times: { $t: 'chargedHits' } },
          notes: 'The damage scales with the Momentum stacks spent (0 to 100); the tunable counts full-charge equivalents.',
          sourceKeys: ['MaxDamageCalc', 'MaxStacks'],
        },
      ],
    },
    {
      ref: '3742#1', name: 'Unsinkable', kind: 'passive',
      effects: [
        { id: 'slow-resist', label: '15% slow resist', grade: 'C', type: 'ignored', reason: 'Already in the stat block as slowResistPercent 15; counting it here would double it.' },
      ],
    },
  ],
};

export default model;
