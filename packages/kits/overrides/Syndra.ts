import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Syndra/Unleashed Power — 3 spheres minimum, 7 maximum (bin value per sphere).
export default { id: 'Syndra', abilities: { E: { drop: [1] }, R: { mix: [{ of: [[0, 5]] }], notes: ['five spheres assumed (minimum 3, maximum 7)'] } } } satisfies ChampionOverride;
