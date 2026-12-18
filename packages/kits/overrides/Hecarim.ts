import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Hecarim/Spirit of Dread (4 s aura, total as listed).
export default { id: 'Hecarim', abilities: { W: { patch: { 0: { hitShare: 0.7 } } } } } satisfies ChampionOverride;
