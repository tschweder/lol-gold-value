import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Hwei — each of Q/W/E opens a spellbook of three spells sharing one cooldown; one spell is cast per cooldown.
// Q: Devastating Fire (QQ) is the standard damage spell; W: Fleeting Current / Pool of Reflection (shield) / Stirring Lights;
// E: three crowd-control spells with identical damage. Passive: bin TotalDamage on the second ability hit on a marked champion.
// The wiki's "Toggle" flag on these templates is the spellbook key press, not a toggle ability.
export default {
  id: 'Hwei',
  parseQuality: 'partial',
  notes: ['spellbook champion: one representative spell per slot (QQ, WW shield at half use, any E); the other six spells are alternatives sharing the cooldown'],
  passive: { trigger: 'onAbility', parts: [dmg('magic', 'P:TotalDamage', { scale: 0.4 })], notes: ['Signature of the Visionary: needs two ability hits and has a per-target lockout'] },
  abilities: {
    Q: { mix: [{ of: [[0, 1]] }], approx: 'Devastating Fire only (Severing Bolt and Molten Fissure are alternatives)' },
    W: { mix: [{ of: [[0, 1]], hitShare: 0.5 }], approx: 'Pool of Reflection shield on half of the casts (the other W spells give move speed or mana)' },
    E: { mix: [{ of: [[0, 1]] }] },
    R: { patch: { 0: { duration: 3 } } },
  },
} satisfies ChampionOverride;
