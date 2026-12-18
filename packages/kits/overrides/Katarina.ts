import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Katarina/Voracity (bin passive TotalDamage when she picks up a Dagger; Q and W each drop one),
// Death Lotus (15 daggers over 2.5 s; the bin's attack-damage part is AD x attack-speed and is not representable).
export default {
  id: 'Katarina',
  passive: { trigger: 'onAbility', parts: [dmg('magic', 'P:TotalDamage', { scale: 0.4 })], notes: ['Dagger pick-up: about two per five ability casts'] },
  // QA (second review): each dagger also deals 16% bonus AD (+50% per 100% bonus attack speed) physical damage (wiki "Physical Damage Per Dagger",
  // bin ADDamageCalc = bonus AD x (0.16 + 0.5 x bonus attack speed)). The attack-speed factor is not representable, but dropping the whole term made
  // attack damage worthless on her ultimate: 15 x 16% = 240% bonus AD is added (literal; the attack-speed part is left out).
  abilities: { R: { mix: [{ of: [[1, 1]], hitShare: 0.6 }], parts: [{ kind: 'damage', damageType: 'physical', ratios: [{ stat: 'bonusAd', coeff: 2.4 }], hitShare: 0.6 }], approx: 'all 15 daggers at 60% channelled; the physical part is counted at zero bonus attack speed (16% bonus AD per dagger)' } },
} satisfies ChampionOverride;
