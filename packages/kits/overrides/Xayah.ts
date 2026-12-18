import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Xayah/Double Daggers (two daggers), Bladecaller (per feather; several feathers per recall).
export default {
  id: 'Xayah',
  abilities: {
    Q: { mix: [{ of: [[0, 2]], hitShare: 0.8 }] },
    E: { mix: [{ of: [[0, 4]], hitShare: 0.7 }, { of: [[1, 4]], hitShare: 0.7 }], notes: ['four feathers recalled through the target'] },
  },
} satisfies ChampionOverride;
