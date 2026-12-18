import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Ambessa/Cunning Sweep + Sundering Slam (the two Q forms are cast one after the other; bin values are the
// blade-edge "increased" damage); Repudiation deals x1.5 only when it blocks an immobilising effect.
export default {
  id: 'Ambessa',
  // QA round 2 (audit B3 / release-fixlist D6): wiki Drakehound's Step: every ability cast empowers her next attack, which restores 40-70 energy (levels 1/7/13).
  resourceRefundPerSecond: 16.5,
  resourceRefundWhy: 'the empowered attack after each ability restores 55 energy at level 11; three of them per 10 s fight',
  abilities: {
    Q: { mix: [{ of: [[0, 1]], hitShare: 0.75 }, { of: [[1, 1]], hitShare: 0.75 }], notes: ['both Q forms per cooldown, edge damage; hitShare 0.75 for inner-hit / missed second cast'] },
    W: { drop: [2], notes: ['increased damage on a blocked crowd-control effect not counted'] },
  },
} satisfies ChampionOverride;
