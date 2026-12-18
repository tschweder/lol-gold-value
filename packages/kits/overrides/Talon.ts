import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: bin TalonQ LeapDamage (65-145 + 100% bonus AD); in melee range it crits for x1.5 (EnhancedDamageMod) — the bin's
// crit formula is a product and is not parsed. Blade's End (bin passive BleedDamage after 3 ability stacks).
export default {
  id: 'Talon',
  passive: { trigger: 'onAbility', parts: [dmg('physical', 'P:BleedDamage', { scale: 1 / 3, duration: 2 })], notes: ['bleed after three ability hits'] },
  abilities: {
    Q: { parts: [dmg('physical', 'LeapDamage', { scale: 1.25 })], notes: ['half of the casts in melee range (x1.5)'] },
    W: { patch: { 1: { hitShare: 0.7 } } },
    R: { patch: { 1: { hitShare: 0.7 } } },
  },
} satisfies ChampionOverride;
