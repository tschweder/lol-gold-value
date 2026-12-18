import { dmg, shield } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Yone/Spirit Cleave — 10-50 + 8/9/10/11/12% of the target's max health, half physical and half magic
// (bin YoneW data values BaseDamage and MaxHealthDamage; the tooltip halves them inline, which the heuristics misread).
export default {
  id: 'Yone',
  abilities: {
    Q: { drop: [1], patch: { 0: { canCrit: true } } },
    W: {
      parts: [
        dmg('physical', 'BaseDamage', { scale: 0.5 }), dmg('physical', 'MaxHealthDamage', { ratioOf: 'targetMaxHealth', scale: 0.5 }),
        dmg('magic', 'BaseDamage', { scale: 0.5 }), dmg('magic', 'MaxHealthDamage', { ratioOf: 'targetMaxHealth', scale: 0.5 }),
        shield('WShield'),
      ],
    },
  },
} satisfies ChampionOverride;
