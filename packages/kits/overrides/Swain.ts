import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Swain/Death's Hand (5 bolts; "Total Damage" on one target), Demonic Ascension (drain per second for 12 s + Demonflare).
export default {
  id: 'Swain',
  abilities: {
    Q: { drop: [0], patch: { 1: { hitShare: 0.7 } } },
    W: { patch: { 0: { hitShare: 0.6 } } },
    R: { patch: { 0: { perSecond: true, duration: 12, hitShare: 0.7 }, 1: { duration: 12, hitShare: 0.7 } } },
  },
} satisfies ChampionOverride;
