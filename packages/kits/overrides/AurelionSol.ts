import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Aurelion Sol/Breath of Light (channel, damage per second + a burst every full second),
// Singularity (5 s zone), Falling Star (The Skies Descend only at 75 Stardust: +25%; shockwave 90%).
export default {
  id: 'AurelionSol',
  abilities: {
    Q: { patch: { 0: { duration: 3.25 }, 1: { perSecond: true, duration: 3.25 } }, cooldownStartsOnEnd: true, maxTargets: 1, notes: ['channel held for its 3.25 s (unlimited at rank 5, where other casts interrupt it about as often); the 3 s cooldown starts when the channel ends; burst once per second; full damage only to the first enemy hit (others take 50%: not counted); Stardust %-health bonus ignored'] },
    E: { patch: { 0: { hitShare: 0.6 } }, notes: ['enemies rarely stay in the zone for the full 5 s'] },
    R: { drop: [1, 2], notes: ['Falling Star only (The Skies Descend requires 75 Stardust)'] },
  },
} satisfies ChampionOverride;
