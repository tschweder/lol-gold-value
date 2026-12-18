import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Kha'Zix/Void Assault — two stealth casts, each re-arming Unseen Threat (bin passive TotalDamage on the next attack).
export default {
  id: 'Khazix',
  abilities: { R: { parts: [dmg('magic', 'P:TotalDamage', { scale: 2 })], targeting: 'single', approx: 'stealth ultimate counted as two Unseen Threat procs; the evolution choices are not modelled' } },
} satisfies ChampionOverride;
