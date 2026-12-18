import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Graves/New Destiny — each attack fires 4 pellets: first 70-100% AD, each further pellet a third of that
// (bin SingleBulletDamage / MultiBulletDamage); Collateral Damage: reduced damage only for enemies behind the first target.
export default {
  id: 'Graves',
  autoUptime: 0.7,
  passive: { trigger: 'onHit', parts: [{ kind: 'damage', damageType: 'physical', calc: ['P:SingleBulletDamage', ['P:MultiBulletDamage', 1.5]], ratios: [{ stat: 'ad', coeff: -1 }] }], notes: ['attack = first pellet + 1.5 further pellets on average, expressed as the difference to a normal 100% AD attack (negative at low levels)', 'autoUptime lowered: two shells, then a reload'] },
  abilities: { Q: { patch: { 1: { hitShare: 0.7 } } }, R: { drop: [1] } },
} satisfies ChampionOverride;
