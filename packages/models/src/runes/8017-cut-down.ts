import type { RuneModel } from '../types.ts';

// Cut Down (8017) - Precision, row 3
//
// Text (data/generated/runes.json):
//   Deal 8% more damage to champions who have more than 60% health.
//
// Bin values:
//   MinBonusDamagePercent (constant) value: 0.05
//   MaxBonusDamagePercent (constant) value: 0.15
//   MinHealthDifference (constant) value: 0.1
//   MaxHealthDifference (constant) value: 1
//   EnemyHealthPercentageThreshold (constant) value: 0.6
//   BonusPercentDamage (constant) value: 0.08
//
// End-of-game stats: var1 = Total Bonus Damage (damage)

const model: RuneModel = {
  runeId: 8017,
  name: 'Cut Down',
  reviewedPatch: '16.23.1',
  textHash: '58828429d6ea',
  effects: [
    {
      id: 'amp', label: '8% more damage to champions above 60% health', grade: 'B', type: 'damageAmp',
      percent: 8, appliesTo: 'all', uptime: 1, onlyAboveTargetHealthPercent: 60,
      notes: 'Counted for the share of the fight the target spends above 60% health (target health spread evenly around the scenario\'s average). The game files still carry the older version\'s values (5-15% by the health difference between you and the target); the current text and BonusPercentDamage / EnemyHealthPercentageThreshold give a flat 8% above 60%, which is used.',
      sourceKeys: ['BonusPercentDamage', 'EnemyHealthPercentageThreshold'],
    },
  ],
};

export default model;
