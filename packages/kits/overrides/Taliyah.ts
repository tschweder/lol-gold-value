import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Taliyah/Threaded Volley (5 rocks: first full, later ones 40%), Unraveled Earth (boulders detonate when enemies dash through),
// Weaver's Wall (terrain wall).
export default {
  id: 'Taliyah',
  abilities: {
    Q: { mix: [{ of: [[0, 2.6]], hitShare: 0.7 }] },
    E: { mix: [{ of: [[0, 1]] }, { of: [[1, 2]], hitShare: 0.5 }] },
    R: { approx: 'Weaver\'s Wall is terrain / mobility: no damage part' },
  },
} satisfies ChampionOverride;
