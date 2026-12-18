import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Nautilus/Titan's Wrath (while the shield holds, attacks apply a 2 s burn: bin DotDamageCalc), Riptide (three waves,
// later waves 50%), Depth Charge (primary target takes the increased damage).
export default {
  id: 'Nautilus',
  passive: null,
  abilities: {
    W: { mix: [{ of: [[0, 1]] }], parts: [dmg('magic', 'DotDamageCalc', { scale: 3, hitShare: 0.8 })], notes: ['three attacks while the shield holds'] },
    E: { mix: [{ of: [[0, 1.5]] }] },
    R: { drop: [1] },
  },
} satisfies ChampionOverride;
