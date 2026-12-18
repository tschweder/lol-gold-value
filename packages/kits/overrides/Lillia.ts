import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Lillia/Dream-Laden Bough (bin DotPercentTooltip: 5% + 1% per 100 AP of max health over 3 s per ability hit).
export default {
  id: 'Lillia',
  passive: { trigger: 'onAbility', parts: [dmg('magic', 'P:DotPercentTooltip', { ratioOf: 'targetMaxHealth', duration: 3 })], notes: ['burn re-applied (not stacked) by each ability hit'] },
  abilities: { W: { patch: { 0: { hitShare: 0.7 } } } },
} satisfies ChampionOverride;
