import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Zyra — plants grown from seeds by Q / E attack for 8 s (heuristic second part = one plant attack, level-scaled).
export default {
  id: 'Zyra',
  abilities: {
    Q: { mix: [{ of: [[0, 1]] }, { of: [[1, 4]], hitShare: 0.6 }], notes: ['one Thorn Spitter, four attacks, 60% of casts with a seed'] },
    E: { mix: [{ of: [[0, 1]] }, { of: [[1, 4]], hitShare: 0.6 }] },
    R: { drop: [1] },
  },
} satisfies ChampionOverride;
