import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Kennen/Electrical Surge (passive: every 5th attack deals bin TotalDamagePassive), Slicing Maelstrom
// ("Total Single-Target Damage" = 7.5 x one bolt).
export default {
  id: 'Kennen',
  // QA round 2 (audit B3 / release-fixlist D6): wiki Lightning Rush "restores 40 energy upon damaging at least one enemy"; Mark of the Storm: the third stack stuns and restores 25 energy.
  resourceRefundPerSecond: 6.5,
  resourceRefundWhy: 'Lightning Rush restores 40 energy on hit and a Mark of the Storm stun 25; one of each per 10 s fight',
  passive: { name: 'Electrical Surge (W passive)', trigger: 'onHit', parts: [dmg('magic', 'W:TotalDamagePassive', { scale: 0.2 })], notes: ['every fifth attack'] },
  abilities: { R: { mix: [{ of: [[0, 7.5]], hitShare: 0.6 }], notes: ['single-target total of the storm, 60% of the bolts landed'] } },
} satisfies ChampionOverride;
