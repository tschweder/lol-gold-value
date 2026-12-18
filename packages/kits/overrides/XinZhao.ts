import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Xin Zhao/Three Talon Strike (three attacks), Wind Becomes Lightning (slash + thrust 50-190 + 90% AD + 65% AP; the bin
// multiplies the thrust by (1 + 0.333 x crit chance), which is dropped).
export default {
  id: 'XinZhao',
  abilities: {
    Q: { mix: [{ of: [[0, 3]] }] },
    W: { mix: [{ of: [[0, 1]] }], parts: [{ kind: 'damage', damageType: 'physical', base: [50, 85, 120, 155, 190], ratios: [{ stat: 'ad', coeff: 0.9 }, { stat: 'ap', coeff: 0.65 }], hitShare: 0.8 }], notes: ['thrust values from the bin formula ThrustDamage (= wiki), crit-chance multiplier dropped'] },
  },
} satisfies ChampionOverride;
