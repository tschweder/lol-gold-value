import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Quinn/Behind Enemy Lines — 2 s channel to pair up with Valor (move speed), cooldown 3 s once it ends; the only damage is
// Skystrike (60/90/120 + 35% bonus AD around her) when she leaves the form by attacking or casting.
// QA (second pass): with the 3 s cooldown the engine fired Skystrike 4.3 times per 10 s fight (24% of her offense, ultimate haste fit 0.84)
// and those casts used up the cast budget (Q and E counted as zero). She arrives in the form and strikes once per engagement; re-entering
// needs an uninterrupted 2 s channel. 30 s is a modelling value for "once per engagement", not affected by haste.
export default {
  id: 'Quinn',
  abilities: {
    R: { trusted: true, cooldown: [30, 30, 30], cooldownIgnoresHaste: true, notes: ['Skystrike happens once per engagement (she cannot re-enter the form in combat): 30 s is a modelling value; the game cooldown is 3 s after leaving the form'] },
  },
} satisfies ChampionOverride;
