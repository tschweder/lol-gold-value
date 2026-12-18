import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Nunu & Willump/Snowball Barrage (9 snowballs, then a root burst), Absolute Zero (3 s channel for maximum damage).
export default {
  id: 'Nunu',
  abilities: {
    E: { mix: [{ of: [[0, 9]], hitShare: 0.6 }, { of: [[1, 1]], hitShare: 0.6 }] },
    R: { patch: { 1: { hitShare: 0.5 } }, notes: ['full 3 s channel rarely completes on a champion'] },
  },
} satisfies ChampionOverride;
