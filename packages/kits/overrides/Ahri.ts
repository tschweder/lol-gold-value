import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Ahri/Fox-Fire "Total Single-Target Damage" = primary + 2 x subsequent (40% each);
// wiki Ahri/Spirit Rush: three dashes per ultimate, each firing bolts (bin TotalDamage is per bolt/dash).
export default {
  id: 'Ahri',
  abilities: {
    W: { mix: [{ of: [[0, 1], [1, 2]] }], notes: ['single target: first flame + two subsequent flames at 40%'] },
    R: { mix: [{ of: [[0, 3]], hitShare: 0.8 }], notes: ['three dashes per ultimate, one bolt each on the target'] },
  },
} satisfies ChampionOverride;
