import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Ekko/Z-Drive Resonance (every third hit, bin ThreeHitDamage), Parallel Convergence (the %-missing-health damage
// is a passive on attacks against low-health targets, not part of the cast), Chronobreak (heal 100-400% by damage taken).
export default {
  id: 'Ekko',
  passive: { trigger: 'onAbility', parts: [dmg('magic', 'P:ThreeHitDamage', { scale: 0.5 })], notes: ['three-hit proc assumed on every second ability cast (per-target lockout)'] },
  abilities: {
    Q: { patch: { 1: { hitShare: 0.8 } } },
    W: { drop: [0], patch: { 1: { hitShare: 0.6 } }, notes: ['shield only if Ekko enters the zone; passive execute damage on attacks not counted'] },
    R: { mix: [{ of: [[0, 1]] }, { of: [[1, 2]] }], notes: ['heal at twice the minimum (increases with damage taken in the last 4 s)'] },
  },
} satisfies ChampionOverride;
