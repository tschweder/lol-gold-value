import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Lucian/Lightslinger (after an ability the next attack fires a second shot: bin passive TotalDamage 50-60% AD),
// The Culling (22 shots, more with crit chance: bin TotalDamage).
export default {
  id: 'Lucian',
  passive: { trigger: 'onAbility', parts: [dmg('physical', 'P:TotalDamage', { canCrit: true, appliesOnHit: true })], notes: ['second shot after each ability'] },
  abilities: { R: { drop: [0], patch: { 1: { hitShare: 0.6 } }, maxTargets: 1, notes: ['all shots of the channel, 60% landed', 'each shot stops at the first enemy hit (one target, not area damage)'] } },
} satisfies ChampionOverride;
