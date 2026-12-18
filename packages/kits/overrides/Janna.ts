import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Janna/Tailwind — "basic attacks on-hit and Zephyr deal bonus magic damage equal to 30% of her BONUS movement speed";
// wiki Janna/Zephyr: 55-175 (+50% AP)(+30% bonus movement speed). bin: {spell.tailwindself:bonusdamage} = 0.3 x moveSpeed:bonus.
// QA (second pass): the first pass mapped the bonus-move-speed ratio onto total move speed (0.3 x ~335 = +100 damage per cast, more than
// the rank-1 base damage). The kit vocabulary has no bonus move speed, so the term is replaced by a flat value: 30% of a typical bonus
// (45 from boots + the W passive's 6-10% of 315 base move speed = 64-77) = 19-23 damage.
export default {
  id: 'Janna',
  abilities: {
    // QA (ultimate table): Monsoon was 55% of her offense — the full 3 s channel on every ally, with no landing share, while every other channelled
    // ultimate carries one (Nunu 0.5, Katarina 0.6, Fiddlesticks 0.6). 70%: the channel ends when she moves or casts, and allies walk out of it.
    R: { patch: { 0: { hitShare: 0.7 } }, notes: ['70% of the 3 s channel completed on an ally'] },
    W: { mix: [{ of: [[0, 1]], add: { base: [19, 20, 21, 22, 23] } }], notes: ['Tailwind bonus (30% of bonus move speed) added as a flat 19-23 for a typical 64-77 bonus move speed; the kit has no bonus-move-speed stat'] },
  },
} satisfies ChampionOverride;
