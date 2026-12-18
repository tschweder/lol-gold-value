import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Lux/Illumination (bin TotalDamage when an attack or Final Spark detonates the mark), Prismatic Barrier (out and back).
export default {
  id: 'Lux',
  passive: { trigger: 'onAbility', parts: [dmg('magic', 'P:TotalDamage', { hitShare: 0.5 })], notes: ['mark detonated on half of the ability hits'] },
  abilities: { W: { mix: [{ of: [[0, 1.5]], recipient: 'ally' }], notes: ['both passes of the wand on some allies'] } },
} satisfies ChampionOverride;
