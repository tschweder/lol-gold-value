import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Malzahar/Void Swarm (Voidlings attack for 8 s; value = one Voidling attack), Nether Grasp (2.5 s channel + 5 s null zone).
export default {
  id: 'Malzahar',
  abilities: {
    W: { mix: [{ of: [[0, 10]], hitShare: 0.5 }], approx: 'Voidlings counted as 10 attacks at 50% (two Voidlings, five attacks each)' },
    R: { patch: { 1: { hitShare: 0.5 } }, notes: ['target stays in the null zone for the 2.5 s of the suppression'] },
  },
} satisfies ChampionOverride;
