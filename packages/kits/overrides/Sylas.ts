import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Sylas/Hijack — copies an enemy ultimate; its value depends entirely on the stolen ability.
export default { id: 'Sylas', abilities: { Q: { patch: { 1: { hitShare: 0.8 } } }, R: { approx: 'Hijack casts a stolen enemy ultimate: no parts of its own' } } } satisfies ChampionOverride;
