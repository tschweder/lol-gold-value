import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Naafiri/Darkin Daggers (two casts; second scales with missing health), Hounds' Pursuit.
export default { id: 'Naafiri', abilities: { Q: { patch: { 2: { hitShare: 0.8 } } }, R: { drop: [1] } } } satisfies ChampionOverride;
