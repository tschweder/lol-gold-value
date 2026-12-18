import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Kindred/Wolf's Frenzy (Wolf attacks for 8.5 s), Mounting Dread (third attack pounces), Lamb's Respite (4 s of
// no-death zone, then heals everyone inside). Mark-of-the-Kindred scaling is ignored (stack count unknown).
// Mounting Dread cost: the slot spell KindredEWrapper has no mana field (Data Dragon shows 0), but the spell it casts
// (bin KindredE, mana 50 at every rank) does — the wiki's 50 mana is right (found by the wiki cross-check).
export default {
  id: 'Kindred',
  abilities: {
    W: { mix: [{ of: [[1, 5]] }], maxTargets: 1, notes: ['Wolf bites one enemy (the last one Lamb attacked)', 'five Wolf attacks during the 8.5 s zone'] },
    E: { trusted: true, cost: [50, 50, 50, 50, 50], costType: 'mana', notes: ['cost from the inner spell object KindredE (wrapper spell lists 0)'] },
    R: { patch: { 0: { recipient: 'ally' } }, approx: 'only the heal is counted; the 4 s of prevented deaths is not valued' },
  },
} satisfies ChampionOverride;
