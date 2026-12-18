import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Kayle/Divine Ascent — ranged (525 range) from level 6, attacks fire waves from level 11 (bin passive
// PassiveWaveDamage); Starfire Spellblade passive on-hit (bin KayleE EPassiveTotalDamage). All scenario presets are level 6+,
// so the kit is flagged ranged. Divine Judgment: 2.5 s of invulnerability for the target + area damage.
const from11 = Array.from({ length: 18 }, (_, i) => (i + 1 >= 11 ? 1 : 0));
export default {
  id: 'Kayle',
  attackType: 'ranged',
  attackRange: 525,
  notes: ['flagged ranged with 525 range (her state from level 6); levels 1-5 are melee (175)', 'adaptive follows the game flag (physical) although most of her ratios are AP'],
  passive: {
    name: 'Starfire Spellblade (E passive) + Divine Ascent waves', trigger: 'onHit',
    parts: [dmg('magic', 'E:EPassiveTotalDamage'), dmg('magic', 'P:PassiveWaveDamage', { scale: from11 })],
    notes: ['E on-hit by assumed E rank per level; wave damage from level 11'],
  },
  abilities: {
    E: { maxTargets: 1, notes: ['empowers one attack: one target (the splash from level 16 is not counted)'] },
    // QA (second pass): the first pass added the 2.5 s of invulnerability as a shield of 20% of KAYLE's max health on an ally (and, as an area
    // ability, the engine doubled it). The invulnerability is now carried by utilityShare 0.20 (src/utility.ts); the area damage is the only part.
    R: { trusted: true, approx: 'the 2.5 s of invulnerability is carried by utilityShare, not by a part' },
  },
} satisfies ChampionOverride;
