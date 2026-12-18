import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Rumble — abilities are 50% stronger in the Danger Zone (heuristic blends are 50/50); Flamespitter 3 s cone, The Equalizer 4.5 s lane.
export default { id: 'Rumble', abilities: { Q: { patch: { 0: { hitShare: 0.7 } } }, R: { patch: { 0: { hitShare: 0.5 } } } } } satisfies ChampionOverride;
