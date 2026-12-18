import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Rammus/Defensive Ball Curl (bonus magic damage on his attacks for 6 s), Soaring Slam (second number = Powerball damage carried over).
export default { id: 'Rammus', abilities: { W: { mix: [{ of: [[0, 4]] }], notes: ['four attacks during the 6 s buff; resistances not modelled'] }, R: { drop: [1] } } } satisfies ChampionOverride;
