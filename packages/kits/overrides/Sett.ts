import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Sett/Knuckle Down (two punches; the 100% AD is the attack itself), Haymaker (true damage 80-160 + 25% (+25% per 100
// bonus AD) of expended Grit; Grit also becomes a decaying shield; max Grit = 50% max health), The Show Stopper (bin DamageCalc +
// MaxHealthDamageCalc = 40/50/60% of the primary target's BONUS health).
export default {
  id: 'Sett',
  parseQuality: 'partial',
  abilities: {
    Q: { mix: [{ of: [[0, 2]] }], notes: ['two empowered punches, bonus damage only'] },
    // QA (second review): the Grit conversion is 25% (+25% per 100 bonus AD); the first pass dropped the bonus-AD term (x2 at 100 bonus AD).
    W: { parts: [{ kind: 'damage', damageType: 'true', calc: 'DamageCalc', ratios: [{ stat: 'maxHealth', coeff: 0.0625, coeffScaling: [{ stat: 'bonusAd', coeff: 0.000625 }] }], hitShare: 0.7 }, { kind: 'shield', ratios: [{ stat: 'maxHealth', coeff: 0.125 }], recipient: 'self' }], approx: 'Grit is game state: half of the maximum (25% of max health) assumed expended -> +6.25% max health true damage and a decaying shield counted at half of it' },
    R: { parts: [dmg('physical', 'DamageCalc'), dmg('physical', 'MaxHealthDamageCalc', { ratioOf: 'targetMaxHealth', scale: 0.4 })], approx: 'scales with the target\'s bonus health, which the kit vocabulary lacks: 40% of the target\'s max health assumed to be bonus health' },
  },
} satisfies ChampionOverride;
