import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: bin passive calc Damage (35-182 + 60% bonus AD + 55% AP by level) — empowered attack after an ability hit
// and crossing the ring (wiki Akali/Assassin's Mark). Q/E/R match the wiki 1:1.
export default {
  id: 'Akali',
  // QA round 2 (audit B3 / release-fixlist D6): Twilight Shroud restores 100 energy (wiki: "Akali restores 100 energy over 0.4 seconds") and has no cost.
  resourceRefundPerSecond: 10,
  resourceRefundWhy: 'Twilight Shroud restores 100 energy; one cast per 10 s fight (cooldown 20-16 s)',
  passive: { trigger: 'onAbility', parts: [dmg('magic', 'P:Damage', { hitShare: 0.6 })], notes: ['empowered attack after an ability hit; assumed for 60% of ability casts'] },
  abilities: { W: { costType: 'none', notes: ['no cost: it restores 100 energy (counted in resourcePool.regenPerSecond)'] } },
} satisfies ChampionOverride;
