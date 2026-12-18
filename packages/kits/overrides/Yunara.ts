import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence (new champion, bin + wiki Yunara): Cultivation of Spirit — passive on-hit magic damage (Calc_Passive_Damage); the active has
// no cooldown (Trait_NoCooldown): it consumes 8 Unleash (2 per attack on champions) and for 5 s adds attack speed and a second on-hit
// (Calc_Damage). Transcend One's Self (15 s): Q is active for the whole duration and W becomes Arc of Ruin (Calc_RW_Damage) with
// 80% reduced cooldown.
export default {
  id: 'Yunara',
  parseQuality: 'partial',
  passive: {
    name: 'Cultivation of Spirit (Q)', trigger: 'onHit',
    parts: [dmg('magic', 'Q:Calc_Passive_Damage'), dmg('magic', 'Q:Calc_Damage', { hitShare: 0.5 })],
    notes: ['passive on-hit always; active on-hit for about half of the attacks (4 attacks to charge, 5 s active)'],
  },
  abilities: {
    Q: { parts: [], cooldown: [8, 8, 8, 8, 8], cooldownIgnoresHaste: true, notes: ['no cooldown in the data (charged by attacks): 8 s is a modelling value; damage is the on-hit passive; attack speed and spread not modelled'] },
    W: { drop: [2], patch: { 1: { duration: 1 } } },
    // QA (second review): Arc of Ruin REPLACES Arc of Judgment on the same 10 s cooldown while the ultimate is active (wiki W2: "the upgraded version of Arc
    // of Judgment during Transcendent State"), and the W slot already counts its casts. The first pass added two Arc of Ruin casts on top of them. What the
    // ultimate adds is the cast gained from the 80% cooldown refund on entering (bin RW_CDR 0.8): one Arc of Ruin (about the size of a normal W).
    R: { parts: [dmg('magic', 'Calc_RW_Damage', { scale: 1, hitShare: 0.7 })], approx: 'Transcendent State counted as the one extra Arc of Ruin cast gained from the 80% cooldown refund on entering (the W slot already counts the regular casts) at 70% landed; the 15 s of permanent Q activation and the E upgrade are not added' },
  },
} satisfies ChampionOverride;
