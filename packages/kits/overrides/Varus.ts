import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Varus/Blighted Quiver — attacks deal on-hit magic damage (bin OnHitDamage, generated as the passive) and apply Blight;
// abilities detonate Blight for %-max-health damage per stack (bin MaxPercentHPPerStack = 3 stacks). Piercing Arrow charges min -> max.
const blight = (share: number) => dmg('magic', 'W:MaxPercentHPPerStack', { ratioOf: 'targetMaxHealth', hitShare: share });
export default {
  id: 'Varus',
  abilities: {
    Q: { mix: [{ of: [[0, 0.3], [1, 0.7]] }], addParts: [blight(0.6)], notes: ['mostly charged; Blight (3 stacks) detonated on 60% of casts'] },
    W: { parts: [], notes: ['on-hit damage is the champion passive; Blight detonation is counted on Q / E / R'] },
    E: { addParts: [blight(0.4)] },
    R: { addParts: [blight(0.6)] },
  },
} satisfies ChampionOverride;
