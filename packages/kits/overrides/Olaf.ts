import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Olaf/Ragnarok — bonus AD (bin calc AD: 10/20/30 + 25% AD), crowd-control immunity, 3 s extended by attacks.
export default {
  id: 'Olaf',
  // Reckless Swing (wiki: "the health cost is equal to 40% of Reckless Swing's true damage value"; refunded only when it kills):
  // 0.4 × (70 to 250 + 50% AD).
  abilities: {
    E: { healthCost: { base: [28, 46, 64, 82, 100], ratios: [{ stat: 'ad', coeff: 0.2 }] } },
    W: { drop: [1] },
    R: { parts: [{ kind: 'damage', damageType: 'physical', calc: 'AD', perSecond: true, duration: 6 }], approx: 'AD steroid expressed as equivalent damage per second (bonus AD x about 1.0 AD-ratio worth of hits per second, 6 s)' },
  },
} satisfies ChampionOverride;
