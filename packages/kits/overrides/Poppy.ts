import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Poppy/Hammer Shock (second hit after 1 s), Heroic Charge (second hit on terrain collision), Keeper's Verdict (tap = half damage).
export default {
  id: 'Poppy',
  abilities: { Q: { patch: { 1: { hitShare: 0.7 } } }, E: { patch: { 1: { hitShare: 0.6 } } }, R: { mix: [{ of: [[0, 0.5], [1, 0.5]] }] } },
} satisfies ChampionOverride;
