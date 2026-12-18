import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Lissandra/Frozen Tomb — the heal only happens when she casts it on herself.
export default { id: 'Lissandra', abilities: { R: { patch: { 0: { hitShare: 0.3 } }, notes: ['self-cast (heal + stasis) assumed for 30% of casts'] } } } satisfies ChampionOverride;
