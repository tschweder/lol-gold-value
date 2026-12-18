import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Viktor/Siphon Power (missile + empowered attack whose total includes 100% AD), Arcane Storm (initial hit + 6 ticks: "Total" = 100-250 + 6 x tick).
export default {
  id: 'Viktor',
  abilities: {
    Q: { mix: [{ of: [[0, 1]] }, { of: [[2, 1]], add: { ratios: [{ stat: 'ad', coeff: -1 }] } }, { of: [[1, 1]] }] },
    R: { mix: [{ of: [[0, 1]] }, { of: [[1, 6]], perSecond: undefined, duration: 6.5, hitShare: 0.6 }], notes: ['six storm ticks over 6.5 s, 60% landed'] },
  },
} satisfies ChampionOverride;
