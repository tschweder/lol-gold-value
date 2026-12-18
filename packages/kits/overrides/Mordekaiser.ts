import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Mordekaiser/Darkness Rise (bin AuraDamagePerStack + PercentHealthForAura % max health per second at 3 stacks;
// attacks deal +40% AP: BonusAPAuto), Indestructible (shield stored from damage, 5-30% max health; 35-45% can be converted to healing),
// Realm of Death (7 s duel, steals 10% of the target's stats).
export default {
  id: 'Mordekaiser',
  passive: {
    trigger: 'perSecond',
    parts: [dmg('magic', 'P:AuraDamagePerStack', { hitShare: 0.7 }), dmg('magic', 'P:PercentHealthForAura', { ratioOf: 'targetMaxHealth', percentPoints: true, hitShare: 0.7 }), dmg('magic', 'P:BonusAPAuto', { scale: 0.6 })],
    notes: ['aura active 70% of a fight; +40% AP on attacks folded in at 0.6 attacks per second'],
  },
  abilities: {
    Q: { trusted: true, notes: ['level-scaled base collapsed per rank; isolated-target bonus at 50%'] },
    W: { mix: [{ of: [[1, 0.5], [2, 0.5]] }], notes: ['shield at the midpoint of its 5-30% max health range'] },
    R: { approx: 'Realm of Death (isolating duel, 10% stat steal) has no damage part: not modelled' },
  },
} satisfies ChampionOverride;
