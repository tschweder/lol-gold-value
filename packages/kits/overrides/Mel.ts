import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Mel/Radiant Barrage (bin TotalDamageTT = all explosions), Golden Eclipse (bin UltFlatDamage + UltStackDamage per Overwhelm stack).
export default {
  id: 'Mel',
  abilities: {
    Q: { parts: [dmg('magic', 'TotalDamageTT', { hitShare: 0.75 })] },
    E: { patch: { 1: { duration: 2 } } },
    R: { parts: [dmg('magic', ['UltFlatDamage', ['UltStackDamage', 5]])], notes: ['five Overwhelm stacks assumed'] },
  },
} satisfies ChampionOverride;
