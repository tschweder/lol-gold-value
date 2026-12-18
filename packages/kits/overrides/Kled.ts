import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Kled/Jousting (two dashes), Chaaaaaaaarge!!! (shield grows while charging; damage 4-12% (+3-9% per 100 bonus AD) by distance).
export default {
  id: 'Kled',
  abilities: {
    Q: { patch: { 1: { hitShare: 0.7 } } },
    E: { mix: [{ of: [[0, 2]], hitShare: 0.8 }] },
    R: { mix: [{ of: [[0, 0.5]] }, { of: [[1, 2 / 3]] }], targeting: 'single', notes: ['half of the maximum shield, two thirds of the maximum charge damage'] },
  },
} satisfies ChampionOverride;
