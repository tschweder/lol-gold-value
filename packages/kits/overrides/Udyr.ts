import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Udyr — four stances (Q/W/E/R) with 6 ranks and a 6 s cooldown each; there is no ultimate. Recasting an active
// stance "Awakens" it (stronger effect on a long shared cooldown). Wilding Claw: next two attacks deal %-max-health damage,
// attacks gain on-hit damage while in the stance (bin UdyrQ OnHitDamage). Wingborne Storm: 4 s storm.
export default {
  id: 'Udyr',
  parseQuality: 'partial',
  notes: ['stance champion without an ultimate: the R slot is a basic stance on a 6 s cooldown (ultimate haste applies to nothing meaningful)', 'Awakened (recast) versions of the stances are not modelled'],
  passive: { name: 'Wilding Claw on-hit (Q stance)', trigger: 'onHit', parts: [dmg('physical', 'Q:OnHitDamage', { hitShare: 0.4 })], notes: ['in Wilding Claw stance for about 40% of attacks'] },
  abilities: {
    Q: { mix: [{ of: [[0, 2]] }], maxTargets: 1, notes: ['two empowered attacks on one target'] },
    W: { mix: [{ of: [[0, 1]] }], notes: ['base shield; life steal on the next attacks not modelled'] },
    // QA (second review): the stance also empowers the next two attacks to deal PulseDamage (10-40 by level + 35% AP) to enemies in the storm
    // (wiki Wingborne Storm, bin PulseDamage); the first pass had only the storm (20-100 + 35% AP per second for 4 s).
    R: { mix: [{ of: [[0, 1]], hitShare: 0.75 }], addParts: [dmg('magic', 'PulseDamage', { scale: 2, hitShare: 0.9 })], notes: ['storm for 4 s (75% uptime on a target) plus the two empowered attacks'] },
  },
} satisfies ChampionOverride;
