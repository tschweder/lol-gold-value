import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Overlord's Bloodmail (2501) - legendary, 3300 g
// Stats: health 550, attackDamage 40
//
// Passive texts and bin values (data/research/sr-items.json):
//   2501#0 Tyranny: Gain 2.5% of your bonus Health as Attack Damage.
//       HPToADPercentage (constant) value: 2.5, raw: 0.025, displayMultiplier: 100
//   2501#1 Retribution: Gain up to 10% increased Attack Damage based on your percent missing Health.
//       MissingHealthAD (constant) value: 10, raw: 0.1, displayMultiplier: 100
//   hidden values: {"MissingHealthThreshold":0.7}

const model: ItemModel = {
  itemId: 2501,
  name: "Overlord's Bloodmail",
  reviewedPatch: '16.23.1',
  textHash: '92a5451c7171',
  tunables: {
    retributionAverage: { label: 'Average Retribution bonus', default: 5, min: 0, max: 10, step: 0.5, unit: '% attack damage', help: 'Retribution grows from 0% at full health to 10% at 30% health or less. 5% means you fight at about 65% health on average.' },
  },
  referenceUsers: HINT.fighter,
  passives: [
    {
      ref: '2501#0', name: 'Tyranny', kind: 'passive',
      effects: [
        {
          id: 'health-to-ad', label: 'Attack damage equal to 2.5% of bonus health', grade: 'A', type: 'stat',
          stats: { attackDamage: { ratios: [{ stat: 'bonusHealth', coeff: 0.025 }] } }, uptime: 1,
          notes: "Bonus health includes the item's own 550 (13.75 attack damage from the item alone).",
          sourceKeys: ['HPToADPercentage'],
        },
      ],
    },
    {
      ref: '2501#1', name: 'Retribution', kind: 'passive',
      effects: [
        {
          id: 'missing-health-ad', label: 'Up to 10% more attack damage at low health', grade: 'B', type: 'statAmp',
          stat: 'attackDamage', percent: { $t: 'retributionAverage' }, scope: 'total',
          notes: 'The bonus scales linearly with missing health and is capped at 70% missing (hidden MissingHealthThreshold 0.7). The tunable is the average bonus over a fight, as a percent of total attack damage.',
          sourceKeys: ['MissingHealthAD', 'MissingHealthThreshold'],
        },
      ],
    },
  ],
  modelNotes: 'Retribution is modelled as a constant average bonus; the fact that it is largest exactly when you are about to die (and smallest in the opening burst) is not modelled.',
};

export default model;
