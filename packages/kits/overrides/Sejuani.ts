import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Sejuani/Winter's Wrath (two swings; "Total Physical Damage" = 1.5 x the second), Permafrost (needs 4 Frost stacks;
// the 1.5 s Cooldown field is only the cast lockout: bin data value PerChampionCD = 8 s per target), Glacial Prison (more damage at range).
export default {
  id: 'Sejuani',
  abilities: {
    W: { mix: [{ of: [[0, 1.5]] }] },
    E: { cooldown: [8, 8, 8, 8, 8], maxTargets: 1, notes: ['one target (the enemy with 4 Frost stacks)', 'cooldown = per-champion lockout (bin PerChampionCD 8 s); the Cooldown field is 1.5 s'] },
    R: { mix: [{ of: [[0, 0.5], [1, 0.5]] }] },
  },
} satisfies ChampionOverride;
