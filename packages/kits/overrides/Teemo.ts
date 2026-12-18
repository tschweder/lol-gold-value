import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Teemo/Toxic Shot (on-hit impact damage + a 4 s poison that is refreshed, not stacked), Noxious Trap (must be stepped on).
export default {
  id: 'Teemo',
  passive: { name: 'Toxic Shot (E)', trigger: 'onHit', parts: [dmg('magic', 'E:ImpactCalculatedDamage'), dmg('magic', 'E:TotalDotDamage', { scale: 0.35 })], notes: ['poison refreshes on every attack: about 35% of its 4 s total per attack'] },
  // QA round 2 (audit B3 / release-fixlist D6): the first pass let the engine throw the whole stock (5.3 traps) in every 10 s fight at 20% landed. That used up his cast budget (Q counted as
  // zero) and made the recharge time irrelevant (ultimate-haste fit 0.07). Traps are placed before the fight at the rate they recharge: the lockout
  // between casts is now the recharge time (35/30/25 s, bin mAmmoRechargeTime) — one trap per recharge — and 75% of those are stepped on in a fight.
  abilities: { R: { patch: { 0: { hitShare: 0.75 } }, cooldown: [35, 30, 25], notes: ['traps are pre-placed at the rate they recharge: cooldown = recharge time (35/30/25 s), not the 0.25 s lockout; 75% of them are stepped on during a fight'] } },
} satisfies ChampionOverride;
