import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Twitch/Deadly Venom (true damage per second per stack, 6 stacks: bin DamagePerSecondMax), Contaminate (base + per
// stack physical + per stack magic), Spray and Pray (+30/45/60 AD, piercing attacks, 6 s).
export default {
  id: 'Twitch',
  passive: { trigger: 'perSecond', parts: [dmg('true', 'P:DamagePerSecondMax', { hitShare: 0.6 })], notes: ['full venom stacks for 60% of a fight'] },
  abilities: {
    E: { mix: [{ of: [[0, 1], [1, 5]] }, { of: [[3, 5 / 6]] }], notes: ['five venom stacks expunged'] },
    R: { parts: [{ kind: 'damage', damageType: 'physical', calc: 'BonusAD', perSecond: true, duration: 6, canCrit: true }], approx: 'AD steroid expressed as equivalent damage per second (bonus AD x about one attack per second); piercing bolts not modelled' },
  },
} satisfies ChampionOverride;
