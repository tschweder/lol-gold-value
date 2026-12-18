import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Blitzcrank/Power Fist — next attack deals 200% AD (+25% AP): one AD is the attack itself.
// Static Field: passive lightning (heuristic part 0) is a per-attack mark, active is part 1.
export default {
  id: 'Blitzcrank',
  abilities: {
    E: { mix: [{ of: [[0, 1]], add: { ratios: [{ stat: 'ad', coeff: -1 }] } }], notes: ['bonus over the basic attack it empowers'] },
    R: { drop: [0], notes: ['passive lightning marks from attacks not counted'] },
  },
} satisfies ChampionOverride;
