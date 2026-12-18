import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Gragas/Barrel Roll — damage grows to 150% over 2 s of fermenting.
export default {
  id: 'Gragas',
  abilities: { Q: { mix: [{ of: [[0, 0.5], [1, 0.5]] }], notes: ['midpoint between an instant and a fully fermented barrel'] } },
} satisfies ChampionOverride;
