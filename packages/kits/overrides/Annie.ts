import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Annie/Summon: Tibbers — initial burst, then Tibbers' aura deals damage per second for up to 45 s.
export default {
  id: 'Annie',
  abilities: {
    E: { maxTargets: 1, notes: ['Molten Shield goes on one ally; each attacker is burned once'] },
    // QA (second review): Tibbers also attacks for 30/50/70 (+10% AP) magic damage (bin TibbersAADamage; wiki pet box: 0.625 attack speed, 1.736 for
    // his first five attacks while enraged on summon) — more than the aura (10/15/20 + 4% AP per second). Five attacks per 10 s fight are added.
    R: { patch: { 1: { duration: 10, hitShare: 0.6 } }, addParts: [dmg('magic', 'TibbersAADamage', { scale: 3.5 })], notes: ['Tibbers aura counted for a 10 s fight at 60% uptime; five of Tibbers\' own attacks, spread over the enemies in range (a part is per enemy: 3.5 attacks each at the 1.5 targets of an area ability)'] },
  },
} satisfies ChampionOverride;
