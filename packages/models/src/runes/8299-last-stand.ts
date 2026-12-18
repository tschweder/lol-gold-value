import type { RuneModel } from '../types.ts';

// Last Stand (8299) - Precision, row 3
//
// Text (data/generated/runes.json):
//   Deal 5% - 11% increased damage to champions while you are below 60% health. Max damage gained at 30% health.
//   Minimum bonus is 5%.
//   Maximum bonus is granted while below 30% health.
//
// Bin values:
//   MinBonusDamagePercent (constant) value: 0.05
//   MaxBonusDamagePercent (constant) value: 0.11
//   HealthThresholdStart (constant) value: 0.6
//   HealthThresholdEnd (constant) value: 0.3
//
// End-of-game stats: var1 = Total Bonus Damage (damage)

const model: RuneModel = {
  runeId: 8299,
  name: 'Last Stand',
  reviewedPatch: '16.23.1',
  textHash: 'c6a63966e187',
  tunables: {
    averageBonus: { label: 'Average bonus while below 60% health', default: 9.5, min: 5, max: 11, step: 0.5, unit: '%', help: '5% at 60% health rising to 11% at 30% and below. 9.5% = your health spread evenly between 60% and 0% while the bonus is active (the engine\'s holder-health assumption): half of that time between 60% and 30% (8% on average), half below 30% (11%).' },
  },
  effects: [
    {
      id: 'amp', label: '5-11% more damage to champions while you are below 60% health', grade: 'B', type: 'damageAmp',
      percent: { $t: 'averageBonus' }, appliesTo: 'all', uptime: 1, onlyBelowHolderHealthPercent: 60,
      notes: 'Counted for the share of the fight you spend below 60% health (the engine spreads your health evenly around 50%: 60% of the fight). The bonus grows as your health falls; the schema has one percent per effect, so its average while below 60% is the tunable. The damage calculator applies it in full when the request\'s holder health is below 60%.',
      sourceKeys: ['MinBonusDamagePercent', 'MaxBonusDamagePercent', 'HealthThresholdStart', 'HealthThresholdEnd'],
    },
  ],
};

export default model;
