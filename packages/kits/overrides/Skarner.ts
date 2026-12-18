import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Skarner/Shattered Earth — next 3 attacks deal bonus damage, the third (or the thrown boulder) adds %-max-health damage.
export default { id: 'Skarner', abilities: { Q: { mix: [{ of: [[0, 2]] }, { of: [[2, 1]] }] }, E: { patch: { 0: { hitShare: 0.7 } } } } } satisfies ChampionOverride;
