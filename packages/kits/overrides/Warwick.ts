import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Warwick/Eternal Hunger (bin passive OnHitDamage), Infinite Duress (heals for 100% of the damage dealt).
export default {
  id: 'Warwick',
  passive: { trigger: 'onHit', parts: [dmg('magic', 'P:OnHitDamage')] },
  // QA (second review): the heal is 100% of the POST-mitigation damage; the first pass used the pre-mitigation amount.
  abilities: { R: { mix: [{ of: [[0, 1]] }, { of: [[0, 0.6]], kind: 'heal', recipient: 'self' }], maxTargets: 1, notes: ['heal = damage actually dealt (post-mitigation): 60% of the pre-mitigation amount assumed (target with about 65 resistance)', 'suppresses one champion'] } },
} satisfies ChampionOverride;
