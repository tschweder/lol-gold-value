import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Azir/Arise! — Sand Soldiers attack instead of Azir when he basic-attacks an enemy in their range
// (bin AzirW soldier damage, level + rank scaled). Summoning itself deals no damage.
export default {
  id: 'Azir',
  autoUptime: 0.7,
  // QA (second review): the soldier stab REPLACES Azir's own attack, but an on-hit passive is added on top of a 100% AD attack. Like Zeri's Burst Fire,
  // the part now carries -100% AD so that attack + passive = one soldier stab (the first pass over-counted every attack by his attack damage).
  passive: { name: 'Sand Soldier attacks (W)', trigger: 'onHit', parts: [{ kind: 'damage', damageType: 'magic', calc: 'W:TotalDamage', ratios: [{ stat: 'ad', coeff: -1 }] }], notes: ['soldier stab per attack command, relative to the basic attack it replaces (-100% AD)'] },
  abilities: { W: { parts: [], notes: ['soldier damage is modelled as the on-hit passive (soldiers attack on Azir\'s attack command)'] } },
} satisfies ChampionOverride;
