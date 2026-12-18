import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Bard/Caretaker's Shrine — heal grows from minimum to maximum over 10 s.
export default {
  id: 'Bard',
  abilities: { W: { mix: [{ of: [[0, 0.5], [1, 0.5]], recipient: 'ally' }], notes: ['shrine heal at the midpoint of its charge'] } },
} satisfies ChampionOverride;
