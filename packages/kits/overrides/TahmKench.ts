import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: Devour has no Cooldown field (0); bin data value TahmKenchRWrapper DataCooldown = 120/100/80 (wiki agrees).
// Enemy: base + %-max-health magic damage; ally: shield. Tongue Lash's AP x bonus-health product term is dropped.
export default {
  id: 'TahmKench',
  parseQuality: 'partial',
  abilities: {
    Q: { mix: [{ of: [[0, 1], [2, 1]] }, { of: [[1, 1]] }], approx: 'the bin multiplies AP by bonus health in one term (not representable): dropped' },
    W: { patch: { 0: { hitShare: 0.6 } }, targeting: 'aoe', notes: ['area knock-up (the bin has no area tag on the wrapper spell)'] },
    R: { mix: [{ of: [[0, 1], [1, 1]], hitShare: 0.5 }, { of: [[2, 1]], hitShare: 0.5 }], cooldown: [120, 100, 80], notes: ['cooldown from bin data value DataCooldown; half of the casts on an enemy, half on an ally'] },
  },
} satisfies ChampionOverride;
