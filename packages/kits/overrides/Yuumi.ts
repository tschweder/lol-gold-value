import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Yuumi — attached to an ally most of the time (her own basic attacks are rare); Zoomies shields the attached ally
// (the second number is mana restored); Final Chapter: 5 waves ("Total Magic Damage" = 2 x one hit, "Total Heal" = 5 x one hit).
export default {
  id: 'Yuumi',
  autoUptime: 0.1,
  passive: null,
  abilities: {
    E: { mix: [{ of: [[0, 1]], recipient: 'ally' }] },
    R: { mix: [{ of: [[0, 2]], hitShare: 0.7 }, { of: [[1, 5]], recipient: 'ally', hitShare: 0.8 }] },
  },
} satisfies ChampionOverride;
