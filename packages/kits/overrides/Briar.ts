import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Briar/Blood Frenzy + Snack Attack (recast bite: 5-65 + 5% AD bonus + missing-health damage on top of the attack),
// Chilling Scream (charged minimum-maximum; bonus damage only if knocked into terrain).
export default {
  id: 'Briar',
  passive: null,
  // Health costs (wiki cost lines): every ability costs 5% of CURRENT health.
  abilities: {
    Q: { healthCost: { percentCurrent: [5, 5, 5, 5, 5] } },
    R: { healthCost: { percentCurrent: [5, 5, 5] } },
    W: { healthCost: { percentCurrent: [5, 5, 5, 5, 5] }, maxTargets: 1, mix: [{ of: [[0, 1]], add: { ratios: [{ stat: 'ad', coeff: -1 }] } }], notes: ['Snack Attack bonus damage over a basic attack; frenzy attack speed and splash not modelled'] },
    E: { healthCost: { percentCurrent: [5, 5, 5, 5, 5] }, mix: [{ of: [[1, 1]], hitShare: 0.8 }, { of: [[2, 1]], hitShare: 0.3 }, { of: [[0, 1]] }], notes: ['fully charged scream; wall-slam bonus assumed on 30% of casts'] },
  },
} satisfies ChampionOverride;
