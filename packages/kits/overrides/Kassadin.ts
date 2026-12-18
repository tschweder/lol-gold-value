import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Kassadin/Riftwalk — 80/95/110 (+50% AP)(+2% max mana); every cast within 15 s (bin RStackDuration) adds a stack (max 4):
// +35/45/55 (+7% AP)(+1% max mana) damage per stack and the mana cost doubles per stack (40 x 2^stacks: 40/80/160/320/640).
// QA (second pass): the first pass kept the flat 40 mana, so the engine cast it 3-6 times per fight for 40 mana each. Cost and damage are
// now the average of a chain cast on cooldown through a 10 s fight: 3 / 4 / 6 casts at rank 1 / 2 / 3 (cooldown 5 / 3.5 / 2 s)
//   mana  (40+80+160)/3 = 93.3 | (40+80+160+320)/4 = 150 | (40+80+160+320+640+640)/6 = 313.3
//   stacks (0+1+2)/3 = 1       | (0+1+2+3)/4 = 1.5       | (0+1+2+3+4+4)/6 = 2.33
export default {
  id: 'Kassadin',
  abilities: { R: { mix: [{ of: [[0, 1], [1, [1, 1.5, 2.3333]]] }], cost: [93.33, 150, 313.33], notes: ['cost and damage are averages over a chain of Riftwalks cast on cooldown in a 10 s fight (3 / 4 / 6 casts by rank): the mana cost doubles and the damage grows per stack'] } },
} satisfies ChampionOverride;
