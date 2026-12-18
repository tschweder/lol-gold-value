import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Orianna/Command: Attack (reduced damage only to targets after the first), Command: Protect (damage only along the ball's path).
export default { id: 'Orianna', abilities: { Q: { drop: [1] }, E: { patch: { 1: { hitShare: 0.3 } }, maxTargets: 1, notes: ['the shield goes on one ally; the ball rarely passes through more than one enemy'] } } } satisfies ChampionOverride;
