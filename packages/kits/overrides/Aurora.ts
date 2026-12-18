import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Aurora/Twofold Hex — cast damage, then the recast returns the bolts for 100-150% of that damage by missing health.
export default {
  id: 'Aurora',
  abilities: { Q: { mix: [{ of: [[0, 0.8]] }, { of: [[0, 1]], hitShare: 0.8 }], notes: ['first cast (heuristic blend / 1.25) plus the recast at 125% of it (midpoint of its missing-health range)'] } },
} satisfies ChampionOverride;
