import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Camille/Tactical Sweep (the "heal" number is 100% of the bonus damage dealt to champions, not a flat heal),
// The Hextech Ultimatum (bonus magic damage on each attack against the trapped target for 2.5/3.25/4 s).
export default {
  id: 'Camille',
  abilities: {
    W: { mix: [{ of: [[0, 1]] }, { of: [[1, 1]], hitShare: 0.7 }], notes: ['outer-cone bonus on 70% of casts; self-heal from the bonus damage not modelled'] },
    // QA (second review): the zone lasts 2.5 / 3.25 / 4 s by rank (wiki "Zone Duration"), so 3 / 4 / 5 attacks (about 1.2 per second with her Q resets)
    // instead of 3 at every rank: 12 / 24 / 40% of current health instead of 12 / 18 / 24%.
    R: { mix: [{ of: [[0, [3, 4, 5]]] }], maxTargets: 1, notes: ['bonus damage only against the one trapped champion', 'on-hit bonus counted for 3 / 4 / 5 attacks during the 2.5 / 3.25 / 4 s zone'] },
  },
} satisfies ChampionOverride;
