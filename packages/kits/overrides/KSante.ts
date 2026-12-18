import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki K'Sante/All Out — the "35% max health" figure is the health K'Sante gives up, not a heal.
export default { id: 'KSante', abilities: { R: { drop: [2], notes: ['All Out stat conversion (resistances -> damage) not modelled'] } } } satisfies ChampionOverride;
