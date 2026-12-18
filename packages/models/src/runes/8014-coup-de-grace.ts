import type { RuneModel } from '../types.ts';

// Coup de Grace (8014) - Precision, row 3
//
// Text (data/generated/runes.json):
//   Deal 8% more damage to champions who have less than 40% health.
//
// Bin values:
//   EnemyHealthPercentageThreshold (constant) value: 0.4
//   BonusPercentDamage (constant) value: 0.08
//
// End-of-game stats: var1 = Total Bonus Damage (damage)

const model: RuneModel = {
  runeId: 8014,
  name: 'Coup de Grace',
  reviewedPatch: '16.23.1',
  textHash: 'ffa99e5ca678',
  effects: [
    {
      id: 'amp', label: '8% more damage to champions below 40% health', grade: 'B', type: 'damageAmp',
      percent: 8, appliesTo: 'all', uptime: 1, onlyBelowTargetHealthPercent: 40,
      notes: 'Counted for the share of the fight the target spends below 40% health (target health spread evenly around the scenario\'s average).',
      sourceKeys: ['BonusPercentDamage', 'EnemyHealthPercentageThreshold'],
    },
  ],
};

export default model;
