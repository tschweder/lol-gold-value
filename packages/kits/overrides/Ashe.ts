import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Ashe/Ranger's Focus — needs 4 Focus stacks, then for 6 s every attack is a flurry dealing 110-130% AD
// (bin TotalDamage) instead of 100%; no cooldown in the data. Enchanted Crystal Arrow stops at the first champion.
export default {
  id: 'Ashe',
  abilities: {
    Q: {
      mix: [{ of: [[0, 6]], add: { ratios: [{ stat: 'ad', coeff: -6 }] }, canCrit: true }],
      cooldown: [10, 10, 10, 10, 10], cooldownIgnoresHaste: true,
      notes: ['bonus over a normal attack (10-30% AD) x 6 attacks during the 6 s buff; attack speed bonus not modelled', 'cooldown 10 s is a modelling value: 4 attacks to stack Focus + 6 s duration (the data has no cooldown)'],
    },
    R: { maxTargets: 1 },
  },
} satisfies ChampionOverride;
