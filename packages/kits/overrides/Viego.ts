import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Viego/Blade of the Ruined King (passive %-current-health on-hit = generated passive; active stab), Heartbreaker.
export default { id: 'Viego', abilities: { Q: { drop: [0] }, R: { drop: [2, 3] } } } satisfies ChampionOverride;
