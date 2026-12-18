import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Vayne/Silver Bolts (every third hit: bin TotalDamage 4-10% max health true damage), Condemn (bonus only on terrain
// collision), Final Hour (+35/50/65 AD for 8/10/12 s, Tumble stealth).
export default {
  id: 'Vayne',
  passive: { name: 'Silver Bolts (W)', trigger: 'onHit', parts: [dmg('true', 'W:TotalDamage', { ratioOf: 'targetMaxHealth', scale: 1 / 3 })], notes: ['every third attack on the same target'] },
  abilities: {
    W: { parts: [], notes: ['modelled as on-hit damage in the champion passive'] },
    E: { patch: { 1: { hitShare: 0.4 } } },
    // QA (second pass): kept as an equivalent part (see REVIEW.md); the buff lasts 8/10/12 s (bin BaseDuration), so rank 1 is scaled by 8/10.
    R: { parts: [{ kind: 'damage', damageType: 'physical', calc: 'BonusAttackDamage', scale: [0.8, 1, 1], perSecond: true, duration: 10, canCrit: true }], approx: 'AD steroid expressed as equivalent damage per second (bonus AD x about one attack per second; 8 s at rank 1, 10 s of a fight at ranks 2-3)' },
  },
} satisfies ChampionOverride;
