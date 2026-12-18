import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Fizz/Seastone Trident — passive: attacks apply a bleed (bin DoTDamage over 3 s, refreshed, not stacked);
// active: empowered attack (ActiveDamage), then on-hit bonus (OnHitBuffDamage) for 5 s.
export default {
  id: 'Fizz',
  passive: { name: 'Seastone Trident bleed (W passive)', trigger: 'onHit', parts: [dmg('magic', 'W:DoTDamage', { scale: 1 / 3 })], notes: ['bleed is refreshed by every attack: about a third of its 3 s total per attack'] },
  abilities: {
    W: { parts: [dmg('magic', 'ActiveDamage'), dmg('magic', 'OnHitBuffDamage', { scale: 3, hitShare: 0.8 })], notes: ['empowered attack plus three on-hit procs during the 5 s buff'] },
    R: { trusted: true },
  },
} satisfies ChampionOverride;
