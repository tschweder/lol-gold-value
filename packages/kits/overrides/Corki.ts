import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: bin passive BasicAttackTOOLTIP = 20% AD bonus true damage on attacks (wiki Hextech Munitions);
// Missile Barrage: every third missile is a Big One (x2) -> average x1.333 of the normal missile.
export default {
  id: 'Corki',
  passive: { trigger: 'onHit', parts: [dmg('true', 'P:BasicAttackTOOLTIP', { canCrit: true })] },
  abilities: {
    W: { patch: { 0: { hitShare: 0.5 } }, notes: ['burning trail: half of the total counted'] },
    E: { patch: { 0: { hitShare: 0.7 } } },
    R: { mix: [{ of: [[0, 8 / 9]] }], notes: ['two normal missiles per Big One (average x1.333 of a normal missile)'] },
  },
} satisfies ChampionOverride;
