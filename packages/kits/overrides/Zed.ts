import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Zed/Death Mark — 100% AD on arrival; after 3 s the mark pops for 25/40/55% of the damage Zed dealt to the target
// meanwhile. The stored damage is game state: a standard combo (1.5 Razor Shurikens, Shadow Slash and three attacks at rank 5:
// about 520 + 220% bonus AD + 300% AD) is assumed.
export default {
  id: 'Zed',
  // QA round 2 (audit B3 / release-fixlist D6): wiki Living Shadow passive: Zed restores energy (30-50 by rank) when he and a shadow hit the same target with an ability.
  resourceRefundPerSecond: 4,
  resourceRefundWhy: 'Living Shadow refund (30-50 energy) once per 10 s fight',
  abilities: {
    Q: { patch: { 1: { hitShare: 0.5 } }, notes: ['second part: a shadow\'s shuriken on half of the casts'] },
    R: { mix: [{ of: [[0, 1]] }], parts: [{ kind: 'damage', damageType: 'physical', base: [130, 208, 286], ratios: [{ stat: 'bonusAd', coeff: [0.55, 0.88, 1.21] }, { stat: 'ad', coeff: [0.75, 1.2, 1.65] }] }], approx: 'mark detonation = 25/40/55% of an assumed combo (520 + 220% bonus AD + 300% AD)' },
  },
} satisfies ChampionOverride;
