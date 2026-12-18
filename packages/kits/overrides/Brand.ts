import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Brand/Blaze (bin data value PercentHealthDamage: % max health over 4 s per ability hit),
// Pillar of Flame (+25% against Ablaze targets), Pyroclasm (5 bounces, up to 3 on one target).
export default {
  id: 'Brand',
  passive: { trigger: 'onAbility', parts: [dmg('magic', 'P:PercentHealthDamage', { ratioOf: 'targetMaxHealth', percentPoints: true, duration: 4 })], notes: ['Blaze burn per ability hit; the 3-stack detonation is not counted'] },
  abilities: {
    W: { trusted: true, notes: ['half of the casts assumed on Ablaze targets (+25%)'] },
    R: { mix: [{ of: [[0, 2]] }], notes: ['two of the five bounces assumed per enemy champion'] },
  },
} satisfies ChampionOverride;
