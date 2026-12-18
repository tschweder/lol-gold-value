import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Ziggs/Hexplosive Minefield (further mines on the same target deal 40%), Mega Inferno Bomb (full damage only in the centre).
export default {
  id: 'Ziggs',
  abilities: { W: { patch: { 0: { hitShare: 0.7 } } }, E: { mix: [{ of: [[0, 1.8]], hitShare: 0.6 }] }, R: { mix: [{ of: [[0, 0.5], [1, 0.5]] }] } },
} satisfies ChampionOverride;
