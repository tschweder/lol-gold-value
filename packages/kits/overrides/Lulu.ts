import { dmg, heal } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Lulu/Wild Growth — grants 275/425/575 (+55% AP) bonus health (bin TotalBonusHealth) for 7 s: counted as a heal on the ally.
// Help, Pix! is either an ally shield or enemy damage. Pix (bin passive CombinedDamage: three bolts per attack).
export default {
  id: 'Lulu',
  passive: { trigger: 'onHit', parts: [dmg('magic', 'P:CombinedDamage', { hitShare: 0.8 })], notes: ['Pix bolts can be blocked by other units'] },
  abilities: {
    E: { patch: { 0: { hitShare: 0.7 }, 1: { hitShare: 0.3 } }, notes: ['70% of casts as an ally shield, 30% as damage'] },
    R: { parts: [heal('TotalBonusHealth', { recipient: 'ally' })], targeting: 'single', notes: ['bonus health for 7 s counted as healing; knock-up and slow not valued', 'targets ONE ally (QA: the area flag belongs to the knock-up; as an area ability the heal was multiplied by the allies affected)'] },
  },
} satisfies ChampionOverride;
