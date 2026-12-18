import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Darius/Decimate (blade vs handle; heal is % of missing health per champion hit), Crippling Strike (140-160% AD
// total, i.e. +40-60% over the attack), Noxian Guillotine (+20% per Hemorrhage stack, x2 at 5 stacks),
// Hemorrhage (bin BleedDamagePerStack per attack / ability hit, over 5 s).
export default {
  id: 'Darius',
  passive: { trigger: 'onHit', parts: [dmg('physical', 'P:BleedDamagePerStack', { duration: 5 })], notes: ['one Hemorrhage stack of bleed per attack'] },
  abilities: {
    Q: { parts: [dmg('physical', [['BladeDamage', 0.8], ['HandleDamage', 0.2]])], notes: ['80% blade hits; missing-health heal not modelled'] },
    W: { mix: [{ of: [[0, 1]], add: { ratios: [{ stat: 'ad', coeff: -1 }] } }], notes: ['bonus over the basic attack it empowers'] },
    R: { mix: [{ of: [[0, 1.2]] }], notes: ['usually cast at high Hemorrhage stacks: 20% minimum / 80% maximum damage'] },
  },
} satisfies ChampionOverride;
