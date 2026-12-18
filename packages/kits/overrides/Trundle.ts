import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Trundle/Chomp (total includes the attack), Subjugate (drains 20/25/30% (+2% per 100 AP) of the target's max health:
// dealt as damage and gained as healing, half instantly and half over 4 s).
export default {
  id: 'Trundle',
  abilities: {
    Q: { mix: [{ of: [[0, 1]], add: { ratios: [{ stat: 'ad', coeff: -1 }] } }], notes: ['bonus over the basic attack it empowers; AD steal not modelled'] },
    // QA (second review): the heal equals the damage actually dealt (post-mitigation); the first pass used the pre-mitigation amount.
    R: { mix: [{ of: [[0, 1]] }, { of: [[0, 0.6]], kind: 'heal', recipient: 'self' }], maxTargets: 1, notes: ['damage on one champion and a self-heal for the damage dealt; heal = damage actually dealt (post-mitigation): 60% of the pre-mitigation amount assumed (target with about 65 resistance); resistance steal not modelled'] },
  },
} satisfies ChampionOverride;
