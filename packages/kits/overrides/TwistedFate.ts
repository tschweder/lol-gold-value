import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Twisted Fate/Stacked Deck (every 4th attack: bin TwistedFate E BonusDamage), Pick a Card (one of blue / red / gold;
// each total includes the attack's 100% AD; the bin adds a crit-chance product term that is dropped), Destiny (global teleport).
export default {
  id: 'TwistedFate',
  parseQuality: 'partial',
  passive: { name: 'Stacked Deck (E)', trigger: 'onHit', parts: [dmg('magic', 'E:BonusDamage', { scale: 0.25 })], notes: ['every fourth attack'] },
  abilities: {
    W: { mix: [{ of: [[0, 0.25], [1, 0.25], [2, 0.5]], add: { ratios: [{ stat: 'ad', coeff: -1 }] } }], maxTargets: 1, notes: ['one card on one attack (only the red card splashes)', 'card mix 25% blue / 25% red / 50% gold, bonus over the attack; crit-chance scaling dropped'] },
    R: { approx: 'Destiny is a global teleport with vision: no damage part' },
  },
} satisfies ChampionOverride;
