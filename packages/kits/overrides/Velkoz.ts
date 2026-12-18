import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Vel'Koz/Organic Deconstruction (every third ability hit: bin passive TotalDamage true damage).
export default {
  id: 'Velkoz',
  passive: { trigger: 'onAbility', parts: [dmg('true', 'P:TotalDamage', { scale: 1 / 3 })], notes: ['every third ability hit'] },
  abilities: { R: { patch: { 0: { hitShare: 0.7 } } } },
} satisfies ChampionOverride;
