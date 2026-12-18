import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Master Yi/Double Strike (every 4th attack strikes again for bin TotalDamage = 50% AD), Wuju Style (5 s of true on-hit
// damage on a 14 s cooldown: bin MasterYiE TotalDamage), Alpha Strike ("Maximum Single-Target Damage"), Highlander (+25/45/65% attack speed, 7 s).
export default {
  id: 'MasterYi',
  passive: {
    name: 'Double Strike', trigger: 'onHit',
    parts: [dmg('physical', 'P:TotalDamage', { scale: 0.25, canCrit: true, appliesOnHit: true })],
    notes: ['Double Strike every 4th attack'],
  },
  abilities: {
    Q: { mix: [{ of: [[2, 1]], canCrit: true }], notes: ['all four strikes on one target'] },
    W: { patch: { 0: { hitShare: 0.5 } } },
// QA round 2 (audit B3 / release-fixlist D6): Wuju Style sat in the champion passive at 40% uptime, so the E slot showed 0. It is now the E's own part: the bonus true damage
    // (bin TotalDamage 20-40 + 35% bonus AD) on the six attacks of its 5 s, flagged attackModifier (src/attack-modifiers.ts) on the real 14 s cooldown.
    E: { parts: [dmg('true', 'TotalDamage', { scale: 6 })], maxTargets: 1, notes: ['bonus true damage on six attacks during the 5 s of Wuju Style'] },
    R: { parts: [{ kind: 'damage', damageType: 'physical', calc: 'RASBonus', ratioOf: 'ad', percentPoints: true, scale: 0.68, perSecond: true, duration: 7, canCrit: true }], approx: 'attack-speed steroid expressed as extra attacks per second (bonus % x 0.68 base attack speed x AD)' },
  },
} satisfies ChampionOverride;
