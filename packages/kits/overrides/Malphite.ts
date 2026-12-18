import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Malphite/Thunderclap — empowered attack, then cone aftershocks on attacks for 5 s.
export default { id: 'Malphite', abilities: { W: { mix: [{ of: [[0, 1]] }, { of: [[1, 3]] }], notes: ['three aftershock attacks'] } } } satisfies ChampionOverride;
