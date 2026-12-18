import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Jhin/Curtain Call — 4 shots, damage x1-x4 by missing health (heuristic part = midpoint), the fourth shot crits (x2);
// Captive Audience traps must be stepped on.
export default {
  id: 'Jhin',
  abilities: {
    E: { patch: { 0: { hitShare: 0.3 } } },
    R: { mix: [{ of: [[0, 5]], hitShare: 0.7 }], maxTargets: 1, notes: ['each shot stops at the first champion hit (one target, not area damage)', 'three shots + a double-damage fourth shot at the midpoint of the missing-health scaling; 70% landed'] },
  },
} satisfies ChampionOverride;
