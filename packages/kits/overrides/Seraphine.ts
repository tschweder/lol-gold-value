import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Seraphine/Surround Sound — the missing-health heal only triggers if she is already shielded.
export default { id: 'Seraphine', abilities: { W: { patch: { 1: { hitShare: 0.5 } } } } } satisfies ChampionOverride;
