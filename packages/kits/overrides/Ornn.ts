import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Ornn/Bellows Breath (Brittle: bonus %-max-health damage on the next immobilising effect or Ornn's attack),
// Call of the Forge God (second hit only with a successful recast).
export default { id: 'Ornn', abilities: { W: { patch: { 1: { hitShare: 0.6 } } }, R: { patch: { 1: { hitShare: 0.7 } } } } } satisfies ChampionOverride;
