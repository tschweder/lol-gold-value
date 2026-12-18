import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Xerath/Rite of the Arcane — 4/5/6 shots ("Total Magic Damage" = shots x damage).
export default { id: 'Xerath', abilities: { R: { mix: [{ of: [[0, [4, 5, 6]]], hitShare: 0.6 }], notes: ['4/5/6 shots, 60% landed'] } } } satisfies ChampionOverride;
