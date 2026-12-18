import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: bin GarenQ TotalDamage (30-150 + 150% AD, includes the attack); bin GarenE TotalDamage per spin, NumberOfStrikes = 7
// (+1 per 25% bonus attack speed), NearestEnemyBonus 25%; wiki Judgment (spins can crit).
export default {
  id: 'Garen',
  abilities: {
    Q: { parts: [{ kind: 'damage', damageType: 'physical', calc: 'TotalDamage', ratios: [{ stat: 'ad', coeff: -1 }] }], notes: ['bonus over the basic attack it empowers'] },
    E: { parts: [dmg('physical', 'TotalDamage', { scale: 7 * 1.25, hitShare: 0.75, canCrit: true })], notes: ['7 spins with the +25% nearest-enemy bonus; extra spins from attack speed and the armor shred are not modelled'] },
  },
} satisfies ChampionOverride;
