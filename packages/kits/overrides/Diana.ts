import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Diana/Pale Cascade (3 orbs; shield refreshed when all detonate), Moonfall (base damage + bonus per extra champion),
// Moonsilver Blade (bin CleaveDamage every third attack).
export default {
  id: 'Diana',
  passive: { trigger: 'onHit', parts: [dmg('magic', 'P:CleaveDamage', { scale: 1 / 3 })], notes: ['every third attack'] },
  abilities: {
    W: { mix: [{ of: [[0, 1.5]] }, { of: [[1, 1.5]] }], notes: ['all three orbs; shield counted 1.5 times (refresh after the third orb)'] },
    R: { parts: [dmg('magic', 'RExplosionDamage')], notes: ['base explosion only; bonus per additional champion pulled not counted'] },
  },
} satisfies ChampionOverride;
