import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Volibear/Thundering Smash (total includes the attack), Frenzied Maul (bin TotalDamage; the Wounded-target variant is a
// product and was blended in as zero by the heuristics), Sky Splitter (shield only if Volibear stands in the zone).
export default {
  id: 'Volibear',
  abilities: {
    Q: { mix: [{ of: [[0, 1]], add: { ratios: [{ stat: 'ad', coeff: -1 }] } }] },
    W: { mix: [{ of: [[0, 2]], appliesOnHit: true }, { of: [[1, 1]], hitShare: 0.5 }], notes: ['base bite; heal only on a second bite of a Wounded target'] },
    E: { patch: { 1: { hitShare: 0.5 } } },
  },
} satisfies ChampionOverride;
