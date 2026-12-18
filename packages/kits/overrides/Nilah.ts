import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Nilah/Formless Blade (bin DamageCalc: 100% AD + base, crit-scaled), Apotheosis (ticks + burst; heals are % of damage dealt).
export default { id: 'Nilah', abilities: { Q: { drop: [0], notes: ['life-steal style heal not modelled'] }, R: { drop: [2, 3] } } } satisfies ChampionOverride;
