import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: bin AkshanE calc DamageToDeal = (1 + 0.3 x bonus attack speed) x (8/16/24/32/40 + 25% AD) per shot — a product the
// kit vocabulary cannot hold, so the attack-speed factor is dropped (wiki Heroic Swing "Physical Damage per Shot" agrees).
// R: bin MaxDamagePerBullet = 3 x minimum per bullet (25/35/45 + 15% AD), 5/6/7 bullets (wiki Comeuppance).
// Passive: bin SecondAutoDamage (50% AD second shot) and PassiveProcDamage every three hits.
export default {
  id: 'Akshan',
  passive: {
    trigger: 'onHit',
    parts: [dmg('physical', 'P:SecondAutoDamage', { hitShare: 0.8 }), dmg('magic', 'P:PassiveProcDamage', { scale: 2 / 3 })],
    notes: ['second shot of every attack (50% AD); three-hit proc lands every 1.5 attacks because each attack is two hits'],
  },
  abilities: {
    E: { parts: [{ kind: 'damage', damageType: 'physical', base: [8, 16, 24, 32, 40], ratios: [{ stat: 'ad', coeff: 0.25 }], scale: 4, canCrit: true, appliesOnHit: true }], approx: 'damage per shot x4 shots assumed; the bin multiplies by (1 + 0.3 x bonus attack speed), which is not representable' },
    R: { parts: [dmg('physical', 'MaxDamagePerBullet', { scale: [10 / 3, 4, 14 / 3], hitShare: 0.8 })], notes: ['5/6/7 bullets at twice the minimum damage (execute scaling halfway to its x3 cap); 30% of crit chance applies (canCrit share)'] },
  },
} satisfies ChampionOverride;
