import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Rylai's Crystal Scepter (3116) - legendary, 2600 g
// Stats: health 400, abilityPower 65
//
// Passive texts and bin values (data/research/sr-items.json):
//   3116#0 Rimefrost: Damaging Abilities Slow enemies by 30% for 1 second.
//       SlowAmount (constant) value: 30, raw: 0.3, displayMultiplier: 100
//       SlowDuration (constant) value: 1

const model: ItemModel = {
  itemId: 3116,
  name: "Rylai's Crystal Scepter",
  reviewedPatch: '16.23.1',
  textHash: '1f173a94af3b',
  tunables: {
    slowGold: { label: 'Value of the 30% slow on abilities', default: 350, min: 0, max: 1400, step: 50, unit: 'g', help: 'Judgment call. Every damaging ability slows by 30% for 1 s; see the rationale on the effect. Worth more with damage-over-time or multi-hit abilities, less with one burst rotation.' },
  },
  referenceUsers: HINT.apBruiser,
  passives: [
    {
      ref: '3116#0', name: 'Rimefrost', kind: 'passive',
      effects: [
        {
          id: 'slow', label: 'Damaging abilities slow by 30% for 1 s', grade: 'C', type: 'utility', kind: 'slow', estimateGold: { $t: 'slowGold' },
          rationale: 'A 30% slow takes about 115 move speed from the enemy (30% of roughly 380). The same gap as a permanent bonus on yourself would be 115 × 12 g = 1380 g of flat move speed. Counted at 25%: abilities keep the 1 s slow on the enemies you hit for about half of a fight, and half of what move speed is paid for (moving around the map outside fights) a slow does not give. 1380 × 0.25 ≈ 350 g.',
          sourceKeys: ['SlowAmount', 'SlowDuration'],
        },
      ],
    },
  ],
  modelNotes: 'The slow is not champion-adjusted: the model does not know how often a given champion\'s abilities tick (the kit data has no crowd-control or tick-rate information for this).',
};

export default model;
