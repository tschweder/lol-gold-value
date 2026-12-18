import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Vex/Shadow Surge — second hit needs the recast dash.
export default { id: 'Vex', abilities: { R: { patch: { 1: { hitShare: 0.8 } } } } } satisfies ChampionOverride;
