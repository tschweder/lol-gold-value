import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Nasus/Siphoning Strike — bonus damage 30-110 + stacks (bin TotalDamage also includes 100% AD = the attack itself;
// the stack term is a buff counter). Fury of the Sands: bonus health on cast + %-max-health aura for 15 s.
export default {
  id: 'Nasus',
  parseQuality: 'partial',
  abilities: {
    Q: { mix: [{ of: [[0, 1]], add: { base: [0, 40, 90, 150, 220], ratios: [{ stat: 'ad', coeff: -1 }] } }], approx: 'Siphoning Strike stacks are game state: 0/40/90/150/220 assumed by rank (about 12 per minute at the typical level of each rank)' },
    R: { patch: { 1: { duration: 15, hitShare: 0.6 } } },
  },
} satisfies ChampionOverride;
