import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Shaco/Jack In The Box (single-target value per box attack, 5 s), Hallucinate (clone death explosion; the small numbers are its mini boxes).
export default {
  id: 'Shaco',
  abilities: {
    W: { mix: [{ of: [[1, 5]], hitShare: 0.4 }], notes: ['five box attacks on one target, 40% of boxes triggered'] },
    R: { drop: [1, 2], patch: { 0: { hitShare: 0.6 } } },
  },
} satisfies ChampionOverride;
