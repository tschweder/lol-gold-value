import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Thresh/Flay (passive: attacks charge bonus damage with Souls and wind-up time — buff counters), Dark Passage (shield + Souls).
export default {
  id: 'Thresh',
  abilities: { W: { trusted: true, notes: ['Soul scaling ignored'] }, E: { drop: [0], notes: ['passive charged-attack damage not modelled'] }, R: { patch: { 0: { hitShare: 0.7 } } } },
} satisfies ChampionOverride;
