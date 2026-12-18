import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Caitlyn/Piltover Peacemaker (reduced damage only applies to targets after the first),
// Yordle Snap Trap (headshot bonus on a trapped target), Ace in the Hole (single target, long range but not global).
export default {
  id: 'Caitlyn',
  abilities: {
    Q: { drop: [1] },
    W: { patch: { 0: { hitShare: 0.2 } }, notes: ['traps must be stepped on (and up to 5 can be stored): 20% of placed traps trigger a headshot'] },
    R: { targeting: 'single', trusted: true },
  },
} satisfies ChampionOverride;
