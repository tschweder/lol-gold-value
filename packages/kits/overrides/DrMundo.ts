import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Dr. Mundo/Heart Zapper (4 s of ticks, then a burst; the "heal" is grey-health recovery),
// Blunt Force Trauma (bonus damage 100-140% by missing health), Maximum Dosage (missing-health heal + regeneration).
export default {
  id: 'DrMundo',
  // Health costs (wiki cost lines): Infected Bonesaw 50 to 90 health, healed back in full when it hits a champion
  // (30% of casts are taken to miss: 0.3 × the cost); Heart Zapper 8% of CURRENT health; Blunt Force Trauma 10 to 70 health.
  abilities: {
    Q: { healthCost: { base: [15, 18, 21, 24, 27] }, notes: ['health cost 50-90, refunded on hitting a champion: 30% of it counted'] },
    W: { healthCost: { percentCurrent: [8, 8, 8, 8, 8] }, drop: [2], patch: { 0: { duration: 4 } }, notes: ['grey-health recovery not modelled'] },
    E: { healthCost: { base: [10, 25, 40, 55, 70] }, mix: [{ of: [[0, 1.2]] }], maxTargets: 1, notes: ['midpoint of the missing-health scaling', 'empowers one attack: one target'] },
    R: { trusted: true },
  },
} satisfies ChampionOverride;
