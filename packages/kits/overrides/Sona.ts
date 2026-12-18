import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Sona/Power Chord (bin passive PowerChordDamage on the attack after every third ability).
export default {
  id: 'Sona',
  passive: { trigger: 'onAbility', parts: [dmg('magic', 'P:PowerChordDamage', { scale: 1 / 3 })], notes: ['every third ability'] },
  abilities: { Q: { drop: [2] } },
} satisfies ChampionOverride;
