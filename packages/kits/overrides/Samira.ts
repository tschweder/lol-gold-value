import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Samira/Blade Whirl (two hits), Inferno Trigger (10 shots over 2 s; needs an S style rank; cooldown 5 s not affected by haste).
export default {
  id: 'Samira',
  abilities: {
    Q: { patch: { 0: { canCrit: true } } },
    W: { mix: [{ of: [[0, 2]], hitShare: 0.8 }] },
    // QA (second pass): with the 5 s static cooldown the engine fired three full Inferno Triggers per 10 s fight (63% of her offense) and the
    // ultimate casts used up the whole cast budget (Q / W / E counted as zero). The real gate is the Style meter: six different hits are needed
    // before every cast. 15 s is a modelling value (about 1.7 casts per 10 s fight); the game value is 5 s, not affected by haste.
    R: { mix: [{ of: [[0, 10]], hitShare: 0.7, canCrit: true }], cooldown: [15, 15, 15], cooldownIgnoresHaste: true, notes: ['gated by the Style meter (S rank), not by its 5 s static cooldown: 15 s is a modelling value for the time it takes to rebuild Style'] },
  },
} satisfies ChampionOverride;
