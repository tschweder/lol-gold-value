import type { ItemModel } from '../types.ts';

// Phantom Dancer (3046) - legendary, 2650 g
// Stats: attackSpeedPercent 65, critChancePercent 25, moveSpeedPercent 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   3046#0 Spectral Waltz: Become Ghosted.

const model: ItemModel = {
  itemId: 3046,
  name: 'Phantom Dancer',
  reviewedPatch: '16.23.1',
  textHash: '69c64171c5dd',
  tunables: {
    ghostedGold: { label: 'Value of being Ghosted', default: 100, min: 0, max: 400, step: 25, unit: 'g', help: 'Judgment call. You walk through minions and champions instead of around them; see the rationale on the effect.' },
  },
  passives: [
    {
      ref: '3046#0', name: 'Spectral Waltz', kind: 'passive',
      effects: [
        {
          id: 'ghosted', label: 'Permanently Ghosted (no unit collision)', grade: 'C', type: 'utility', kind: 'mobility', estimateGold: { $t: 'ghostedGold' },
          rationale: 'Ghosting only removes unit collision, so it is priced against move speed. Walking around a minion wave or a body-blocking champion costs a kiting champion roughly a quarter of a second of movement in a 10 s fight, about 2.5% of the distance covered, which is what 2% move speed would buy back: 130 g at 65.1 g per 1%. Counted at 100 g because many fights have nothing in the way.',
        },
      ],
    },
  ],
};

export default model;
