import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Vladimir/Transfusion (every third cast is empowered by Crimson Rush), Hemoplague (heal for the first champion; reduced for others).
export default {
  id: 'Vladimir',
  // Health costs (wiki cost lines): Sanguine Pool 15% of CURRENT health; Tides of Blood 2 to 8% of MAXIMUM health by
  // charge time (the damage part is the fully charged one: 8%).
  abilities: {
    W: { healthCost: { percentCurrent: [15, 15, 15, 15, 15] } },
    E: { healthCost: { ratios: [{ stat: 'maxHealth', coeff: 0.08 }] }, notes: ['health cost at full charge (8% of maximum health)'] },
    Q: { mix: [{ of: [[0, 0.7], [2, 0.3]] }, { of: [[1, 0.7], [3, 0.3]] }], notes: ['30% of casts empowered'] },
    R: { drop: [2] },
  },
} satisfies ChampionOverride;
