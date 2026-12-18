import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Lee Sin/Dragon's Rage — the second number is collision damage to enemies the target is kicked into.
// QA round 2 (audit B3 / release-fixlist D6): Sonic Wave costs 50 energy and Resonating Strike another 25 (wiki cost lines Q1 50 / Q2 25); the Q parts hold both casts, so the
// cost is 75. Flurry (wiki): after an ability his next two attacks restore 20-40 and 10-20 energy (levels 1-13): 52.5 at level 11.
export default {
  id: 'LeeSin',
  resourceRefundPerSecond: 10,
  resourceRefundWhy: 'Flurry: the two attacks after an ability restore 35 + 17.5 energy at level 11; two such pairs per 10 s fight',
  abilities: { Q: { cost: [75, 75, 75, 75, 75], notes: ['cost = Sonic Wave 50 + Resonating Strike 25 energy (both casts are in the parts)'] }, R: { drop: [1] } },
} satisfies ChampionOverride;
