import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki LeBlanc/Mimic — casts an empowered copy of one basic ability (heuristic part 2 = mimicked Distortion).
export default {
  id: 'Leblanc',
  abilities: {
    Q: { patch: { 1: { hitShare: 0.8 } } },
    E: { patch: { 1: { hitShare: 0.6 } } },
    R: { mix: [{ of: [[2, 1]] }], charges: null, notes: ['counted as a mimicked Distortion; mimicked Q / E are alternatives'] },
  },
} satisfies ChampionOverride;
