import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Karma/Mantra — empowers the next basic ability; heuristic parts 0/1 are the Mantra-Q bonus impact and detonation.
export default {
  id: 'Karma',
  abilities: {
    W: { patch: { 1: { hitShare: 0.6 } }, notes: ['second hit only if the tether holds'] },
    E: { targeting: 'single', notes: ['Inspire shields one ally (the area version needs Mantra, which is counted on Q)'] },
    R: { mix: [{ of: [[0, 1]] }, { of: [[1, 1]], hitShare: 0.6 }], notes: ['counted as Mantra + Inner Flame (bonus impact and field detonation); Mantra W / E are alternatives'] },
  },
} satisfies ChampionOverride;
