import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Sion/Soul Furnace — the shield can be detonated for damage after 3 s.
export default { id: 'Sion', abilities: { W: { patch: { 1: { hitShare: 0.6 } } }, R: { patch: { 0: { hitShare: 0.7 } } } } } satisfies ChampionOverride;
