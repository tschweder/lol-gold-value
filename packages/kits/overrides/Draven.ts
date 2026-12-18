import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Draven/Spinning Axe — the bonus applies to every attack made with an axe; caught axes are kept, so with
// two axes most attacks are empowered regardless of the cooldown. Whirling Death hits on the way out and back (reduced).
export default {
  id: 'Draven',
  passive: { name: 'Spinning Axe (Q)', trigger: 'onHit', parts: [dmg('physical', 'Q:TotalDamage', { hitShare: 0.75 })], notes: ['axe bonus on 75% of attacks (axes caught)'] },
  abilities: {
    Q: { parts: [], notes: ['modelled as on-hit damage in the champion passive'] },
    R: { mix: [{ of: [[0, 1.5]], hitShare: 0.8 }], notes: ['out and back, return hit reduced'] },
  },
} satisfies ChampionOverride;
