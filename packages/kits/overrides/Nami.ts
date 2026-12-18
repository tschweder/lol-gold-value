import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Nami/Tidecaller's Blessing — empowers the ally's next 3 attacks or abilities.
export default { id: 'Nami', abilities: { E: { mix: [{ of: [[0, 3]] }], notes: ['three empowered hits by the buffed ally'] } } } satisfies ChampionOverride;
