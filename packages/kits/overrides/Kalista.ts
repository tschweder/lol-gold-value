import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: Rend has no cooldown in the bin or Data Dragon (0); wiki Kalista/Rend lists 10/9.5/9/8.5/8 s (reset on kill).
// bin KalistaExpungeWrapper: NormalDamage (first spear) + AdditionalDamage per further spear. Sentinel's bonus damage needs the Oathsworn ally.
export default {
  id: 'Kalista',
  parseQuality: 'partial',
  abilities: {
    Q: { maxTargets: 1, notes: ['the spear stops at the first target unless it kills it (one target)'] },
    W: { parts: [], notes: ['Soul-Marked bonus damage needs the Oathsworn ally: not counted'] },
    E: { parts: [dmg('physical', ['NormalDamage', ['AdditionalDamage', 4]], { hitShare: 0.8 })], cooldown: [10, 9.5, 9, 8.5, 8], notes: ['5 spears assumed; cooldown from the wiki (the game data lists 0 because it resets on kills)'] },
    R: { approx: 'Fate\'s Call is pure utility (saves the Oathsworn ally): no parts' },
  },
} satisfies ChampionOverride;
