import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Evelynn/Hate Spike "Total Magic Damage" = 4 spikes + 3 marked-target bonus hits; Whiplash is empowered only out
// of Demon Shade; Last Caress deals 140% more below 30% health.
export default {
  id: 'Evelynn',
  abilities: {
    Q: { mix: [{ of: [[0, 4], [1, 3]], hitShare: 0.8 }], maxTargets: 1, notes: ['single-target total (the bonus hits only apply to the marked unit)', 'first spike + three recasts + three bonus hits on the marked target'] },
    E: { mix: [{ of: [[0, 0.7], [1, 0.3]] }], notes: ['30% of casts empowered (from Demon Shade)'] },
    R: { trusted: true },
  },
} satisfies ChampionOverride;
