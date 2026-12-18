import { dmg, heal } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence (new champion, bin + wiki Locke): Ritual Nails throws 3 nails (bin MissileDamage each); an attack consumes them for
// NailDamage per stack, +20% / +40% at two / three stacks. Soul Ignition costs mana plus 2% current health per second (the
// "true damage" is self-inflicted) and heals back damage taken. Passive: on-hit magic damage growing with the target's missing health.
export default {
  id: 'Locke',
  passive: { trigger: 'onHit', parts: [dmg('magic', [['P:MinOnHitDamage', 0.5], ['P:MaxOnHitDamage', 0.5]])], notes: ['midpoint of the missing-health scaling'] },
  abilities: {
    Q: { parts: [dmg('magic', 'MissileDamage', { scale: 2 }), dmg('magic', 'NailDamage', { scale: 2.4 })], notes: ['two of three nails land, then consumed by an attack (2 stacks x 1.2)'] },
    W: { parts: [heal('DamageRestoreAmount', { hitShare: 0.8 }), heal('AdditionalHeal', { hitShare: 0.5 })], costPerSecond: [], cost: [60, 65, 70, 75, 80], notes: ['self-heal; the 2% current health per second cost and the attack / move speed are not modelled'] },
    R: { notes: ['execute threshold (10-14% + stacks) not modelled'] },
  },
} satisfies ChampionOverride;
