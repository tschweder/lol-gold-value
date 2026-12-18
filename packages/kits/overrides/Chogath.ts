import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Cho'Gath/Vorpal Spikes (next 3 attacks), Feast ("Bonus Health Per Stack" is a permanent stat, not a heal).
export default {
  id: 'Chogath',
  abilities: {
    E: { mix: [{ of: [[0, 3]] }], notes: ['three empowered attacks per cast; Feast-stack scaling of the %-health part ignored'] },
    R: { drop: [1], notes: ['Feast stacks (permanent bonus health) not modelled'] },
  },
} satisfies ChampionOverride;
