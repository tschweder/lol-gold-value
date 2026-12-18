import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Sivir/Boomerang Blade (out and back: "Total Maximum Champion Damage" = 2 x), Ricochet (bounces only hit other targets),
// On The Hunt (team move speed).
export default {
  id: 'Sivir',
  abilities: {
    Q: { mix: [{ of: [[0, 2]], hitShare: 0.75 }, { of: [[1, 2]], hitShare: 0.75 }] },
    W: { parts: [], notes: ['bounces hit secondary targets only; attack speed not modelled'] },
    E: { patch: { 0: { hitShare: 0.5 } }, notes: ['heal only when an ability is blocked'] },
    R: { approx: 'On The Hunt is team move speed: no damage part' },
  },
} satisfies ChampionOverride;
