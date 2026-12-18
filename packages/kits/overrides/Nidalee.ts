import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Nidalee — Human form (Javelin Toss / Bushwhack / Primal Surge) and Cougar form (Takedown / Pounce / Swipe) have
// separate cooldowns; the Cougar numbers are calculations on the ultimate (bin AspectOfTheCougar: TotalTakedownDamage,
// TotalPounceDamage, TotalSwipeDamage) and rank up with it (ranks 1-4 at levels 1/6/11/16).
// Javelin: damage grows with distance (bin HumanMinimumDamage -> HumanMaximumDamage); Takedown: up to x2-x2.5 by missing health.
export default {
  id: 'Nidalee',
  parseQuality: 'partial',
  notes: ['form champion: each slot carries the Human and the Cougar ability together on the Human cooldown (Cougar abilities are 6 s); Cougar values use the ultimate rank typical for the level of each basic-ability rank'],
  abilities: {
    Q: { parts: [dmg('magic', [['HumanMinimumDamage', 0.5], ['HumanMaximumDamage', 0.5]], { hitShare: 0.6 }), dmg('magic', 'R:TotalTakedownDamage', { scale: 1.5 })], approx: 'Javelin at mid range (60% hit) + Takedown at x1.5 (missing-health scaling) per cooldown' },
    W: { parts: [dmg('magic', 'DamagePerSecond', { perSecond: true, duration: 4, hitShare: 0.3 }), dmg('magic', 'R:TotalPounceDamage')], approx: 'trap triggered on 30% of casts + one Pounce per cooldown' },
    E: { mix: [{ of: [[0, 1]] }], parts: [dmg('magic', 'R:TotalSwipeDamage')], approx: 'heal (midpoint of missing-health scaling) + one Swipe per cooldown' },
    R: { notes: ['form swap (3 s): no parts'] },
  },
} satisfies ChampionOverride;
