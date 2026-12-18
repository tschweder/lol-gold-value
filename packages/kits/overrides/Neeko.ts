import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Neeko/Shapesplitter (passive: every third attack deals bin PassiveBonusDamageCalc), Blooming Burst (up to two extra blooms).
export default {
  id: 'Neeko',
  passive: { name: 'Shapesplitter (W passive)', trigger: 'onHit', parts: [dmg('magic', 'W:PassiveBonusDamageCalc', { scale: 1 / 3 })], notes: ['every third attack'] },
  abilities: { Q: { mix: [{ of: [[0, 1], [1, 1.5]] }], notes: ['initial bloom + 1.5 of the two possible extra blooms'] } },
} satisfies ChampionOverride;
