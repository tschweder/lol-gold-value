import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Irelia/Ionian Fervor (bin OnHitBonus at max stacks), Vanguard's Edge (missile hit + blade wall crossing).
export default {
  id: 'Irelia',
  passive: { trigger: 'onHit', parts: [dmg('magic', 'P:OnHitBonus', { hitShare: 0.8 })], notes: ['needs 4 stacks: 80% uptime in a fight'] },
  abilities: { R: { mix: [{ of: [[0, 1]] }, { of: [[1, 1]], hitShare: 0.5 }] } },
} satisfies ChampionOverride;
