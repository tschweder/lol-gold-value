import type { ItemModel } from '../types.ts';

// Swiftmarch (3170) - boots, 1000 g
// Stats: moveSpeedFlat 65, slowResistPercent 25
// Item limit groups: Boots (with Chainlaced Crushers, Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Spellslinger's Shoes, Ionian Boots of Lucidity, Armored Advance, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3170#0 Fleetfooted: Reduce the effectiveness of Slows by 25%.
//       SlowResistTooltip (constant) value: 25, raw: 0.25, displayMultiplier: 100
//   3170#1 Noxian Fervor: Gain 5% of your Move Speed as Adaptive Force.
//       MSAdaptiveRatio (constant) value: 5, raw: 0.05, displayMultiplier: 100
//   hidden values: {"MoveSpeedMultiplier":0.04}

const model: ItemModel = {
  itemId: 3170,
  name: 'Swiftmarch',
  reviewedPatch: '16.23.1',
  textHash: '4ed921b5f6e3',
  passives: [
    {
      ref: '3170#0', name: 'Fleetfooted', kind: 'passive',
      effects: [
        { id: 'slow-resist', label: '25% slow resist', grade: 'C', type: 'ignored', reason: 'Already in the stat block as slowResistPercent 25; the engine values it there (as an estimate line), so it is not repeated here.' },
      ],
    },
    {
      ref: '3170#1', name: 'Noxian Fervor', kind: 'passive',
      effects: [
        {
          id: 'adaptive', label: 'Adaptive force: 5% of move speed', grade: 'B', type: 'stat',
          stats: {}, adaptiveForce: { ratios: [{ stat: 'moveSpeed', coeff: 0.05 }] }, uptime: 1,
          notes: 'Adaptive force is ability power (1 per point) or attack damage (0.6 per point: the game value here is 3% of move speed), whichever the champion has more of. One line, so nobody is credited with both.',
          sourceKeys: ['MSAdaptiveRatio'],
        },
      ],
    },
  ],
  modelNotes: 'Tier-3 boots: a free upgrade of Boots of Swiftness after the mid lane role quest (combine cost 0; the 1000 g shown is what the tier-2 boots cost). Over the tier-2 boots it adds 10 move speed (in the stat block) and Noxian Fervor, at no gold cost. Noxian Fervor is adaptive force (5% of move speed), entered with the `adaptiveForce` field: ability power, or 0.6 attack damage per point, whichever the champion has more of.',
};

export default model;
