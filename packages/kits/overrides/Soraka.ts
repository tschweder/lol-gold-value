import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Soraka/Wish — heals every allied champion on the map; Equinox roots after 1.5 s if enemies stay.
// Astral Infusion (wiki cost line: "10% maximum health + 40 to 60 mana"; "if cast while under Rejuvenation, the health cost
// is reduced by 80 to 100%", by rank; Rejuvenation lasts 2.5 s after a Starcall that hits a champion). Starcall's cooldown
// is 8 to 4 s and not every star lands, so 40% of her Astral Infusions are taken as cast under Rejuvenation:
// cost = 10% × (1 − [0.80, 0.85, 0.90, 0.95, 1.00] × 0.4) of maximum health.
export default {
  id: 'Soraka',
  abilities: { W: { healthCost: { ratios: [{ stat: 'maxHealth', coeff: [0.068, 0.066, 0.064, 0.062, 0.06] }] }, notes: ['health cost: 10% of maximum health, reduced by 80-100% under Rejuvenation, assumed for 40% of casts'] },
    E: { patch: { 1: { hitShare: 0.5 } } }, R: { targeting: 'global', maxTargets: 5, trusted: true, notes: ['blend of the normal heal and the +50% heal on allies below 40% health'] } },
} satisfies ChampionOverride;
