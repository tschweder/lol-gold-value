import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence (new champion, bin + wiki Zaahen): The Darkin Glaive — bonus damage on the next attack (two slashes) + heal, recast for a
// second empowered attack; Aureate Rush — base damage, or at the edge x1.5 plus 4/4.5/5/5.5/6% max health magic damage
// (bin BaseDamageCalc / BonusDamageCalc / PercentHPDamage); Grim Deliverance heals for 33% of the damage dealt to champions.
export default {
  id: 'Zaahen',
  notes: ['Determination (stacking % AD, revive at full stacks) is not modelled'],
  abilities: {
    Q: { trusted: true, notes: ['bonus damage only; the wiki total also lists the 100% AD of the attack itself'] },
    E: { parts: [dmg('physical', [['BaseDamageCalc', 0.5], ['BonusDamageCalc', 0.5]]), dmg('magic', 'PercentHPDamage', { ratioOf: 'targetMaxHealth', hitShare: 0.5 })], notes: ['half of the casts hit with the edge'] },
    // QA (second review): the heal is 33% of the damage actually dealt to champions (post-mitigation): 0.33 x 0.6.
    R: { mix: [{ of: [[0, 1]] }, { of: [[0, 0.2]], kind: 'heal', recipient: 'self' }], notes: ['heal = 33% of the damage dealt; 60% of the pre-mitigation amount assumed to get through (target with about 65 resistance)'] },
  },
} satisfies ChampionOverride;
