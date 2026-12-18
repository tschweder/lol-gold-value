import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Bel'Veth/Royal Maelstrom (6 slashes base, damage by missing health) and Endless Banquet (no cooldown: needs a
// Void Coral from a takedown / epic monster; "Bonus Health" is a stat gain, not a heal).
export default {
  id: 'Belveth',
  // QA (plausibility flag damage-low): the R passive on-hit damage (bin BelvethR FinalOnHitDamage 2/4/6 + 3% bonus AD true damage) "generates a
  // stack that increases this damage by the same value" on every hit against the marked target (wiki Endless Banquet): the N-th hit deals N times
  // the value. The first pass (tooltip heuristic) counted one stack on every hit. Average of the 1st to 9th hit of a fight = x5.
  passive: { name: 'Endless Banquet (R passive)', trigger: 'onHit', parts: [dmg('true', 'R:FinalOnHitDamage', { scale: 5 })], notes: ['stacking on-hit true damage: the N-th hit on a target deals N stacks; averaged over the first nine hits of a fight (x5)'] },
  abilities: {
    // QA (second pass): Void Surge can only be cast in a cardinal direction that is off cooldown (bin PerSideCooldown 16/15/14/13/12 s per
    // direction, 4 directions); the Cooldown field 4-1 s is only the lockout between dashes. Without charges the engine cast it 11 times per fight at rank 5.
    Q: { charges: { max: 4, recharge: [16, 15, 14, 13, 12] }, notes: ['four directions, each on its own cooldown (reduced by bonus attack speed, not modelled); the 4-1 s cooldown is the lockout between dashes'] },
    E: { mix: [{ of: [[0, 6]], hitShare: 0.8 }], notes: ['6 slashes (more with attack speed) at the midpoint of the missing-health range'] },
    R: { drop: [1], patch: { 0: { hitShare: 0.5 } }, cooldown: [60, 60, 60], cooldownIgnoresHaste: true, notes: ['no cooldown in the data — gated by Void Coral drops (takedowns, epic monsters); 60 s is a modelling value and ignores haste'], approx: 'availability is takedown-gated, not cooldown-gated: the explosion is counted in half of the fights (a Void Coral only exists after a takedown; QA: at full count it was 41% of her offense)' },
  },
} satisfies ChampionOverride;
