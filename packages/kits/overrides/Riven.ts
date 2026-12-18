import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Riven/Broken Wings — three casts per cooldown ("Total Physical Damage" = 3 x).
export default { id: 'Riven', abilities: { Q: { mix: [{ of: [[0, 3]], hitShare: 0.85 }] }, R: { trusted: true, notes: ['Wind Slash at the midpoint of its missing-health scaling; the +20% AD buff is not modelled'] } } } satisfies ChampionOverride;
