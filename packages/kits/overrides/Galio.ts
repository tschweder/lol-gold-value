import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Galio/Colossal Smash (bin TotalDamage includes 100% AD: the empowered attack replaces the normal one; 5 s cooldown),
// Winds of War (tornado deals %-max-health damage over 2 s).
export default {
  id: 'Galio',
  passive: { trigger: 'perSecond', parts: [{ kind: 'damage', damageType: 'magic', calc: 'P:TotalDamage', ratios: [{ stat: 'ad', coeff: -1 }], scale: 0.2 }], notes: ['Colossal Smash bonus over a normal attack, once per 5 s'] },
  abilities: { Q: { patch: { 1: { hitShare: 0.6 } } }, R: { maxTargets: 5 } },
} satisfies ChampionOverride;
