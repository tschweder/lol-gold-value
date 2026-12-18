import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Illaoi — tentacle slam damage (bin IllaoiQ TentacleDamageTotal, level-scaled, x Q amp) is triggered by Q, W, E-spirit and R;
// Leap of Faith spawns a tentacle per champion hit.
export default {
  id: 'Illaoi',
  parseQuality: 'partial',
  notes: ['tentacle slams triggered by W and during Leap of Faith are not counted (depends on tentacle placement)'],
  abilities: {
    Q: { mix: [{ of: [[1, 1]], hitShare: 0.7 }], notes: ['one amplified tentacle slam'] },
    W: { approx: 'extra slams from nearby tentacles not counted' },
  },
} satisfies ChampionOverride;
