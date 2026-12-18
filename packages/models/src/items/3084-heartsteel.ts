import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Heartsteel (3084) - legendary, 3000 g
// Stats: health 900, baseHealthRegenPercent 100
//
// Passive texts and bin values (data/research/sr-items.json):
//   3084#0 Colossal Consumption (cooldown 30 s): If an enemy champion is nearby for 3 seconds, your next Attack against them deals 70 plus 6% of your max Health as bonus physical damage and grants 10% of the damage as max Health.
//       Cooldown (constant) value: 30
//       TotalDemolishTime (calculation) flat: 3
//       BaseDamage (constant) value: 70
//       MaxHPRatio (constant) value: 6, raw: 0.06, displayMultiplier: 100
//       DamageToMaxHealthRatio (constant) value: 10, raw: 0.1, displayMultiplier: 100
//   3084#1 Goliath: For each 1000 max Health, gain 3% increased size, up to 30%.
//       HealthSizeThreshold (constant) value: 1000
//       SizeAmount (constant) value: 3, raw: 0.03, displayMultiplier: 100
//       SizeCap (constant) value: 30, raw: 0.3, displayMultiplier: 100
//   hidden values: {"PerTargetCooldown":30,"HPRatio":0.06,"DistanceToChampion":700,"RangeTrackingBuffDuration":5}

const model: ItemModel = {
  itemId: 3084,
  name: 'Heartsteel',
  reviewedPatch: '16.23.1',
  textHash: 'cc12de918641',
  tunables: {
    procsPerFight: { label: 'Colossal Consumption hits per fight', default: 1, min: 0, max: 3, step: 0.25, unit: 'hits', help: 'Empowered attacks per fight. Each enemy champion needs to be within 700 units for 3 s and can be hit once per 30 s, so a 10 s fight gives one, or two if you can reach a second champion.' },
    procsSoFar: { label: 'Colossal Consumption hits landed so far', default: 7.5, min: 0, max: 60, step: 0.5, unit: 'hits', help: 'How many times the passive has already fed you, on average over the time you hold the item. Roughly one per minute; over the 15 minutes the scenario holds an item that is 0 at purchase and 15 at the end: 7.5 on average. Each hit adds 7 health plus 0.6% of your maximum health, permanently.' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '3084#0', name: 'Colossal Consumption', kind: 'passive',
      effects: [
        {
          id: 'proc', label: 'Charged attack: 70 (+6% maximum health) physical damage', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { base: 70, ratios: [{ stat: 'maxHealth', coeff: 0.06 }] },
          trigger: { kind: 'oncePerFight', times: { $t: 'procsPerFight' } },
          notes: 'Maximum health includes the health already gained from the passive.',
          sourceKeys: ['BaseDamage', 'MaxHPRatio', 'TotalDemolishTime', 'Cooldown', 'DistanceToChampion'],
        },
        {
          id: 'permanent-health', label: 'Permanent health: 10% of each hit', grade: 'B', type: 'stat',
          // 10% (DamageToMaxHealthRatio) × (70 + 6% maximum health) per hit
          stats: { health: { base: 7, ratios: [{ stat: 'maxHealth', coeff: 0.006 }] } }, uptime: 1,
          stacks: { max: 100, average: { $t: 'procsSoFar' } },
          notes: 'There is no cap in game (the 100 here is only the slider scale). The health gained is 10% of the damage before armor.',
          sourceKeys: ['DamageToMaxHealthRatio', 'BaseDamage', 'MaxHPRatio'],
        },
      ],
    },
    {
      ref: '3084#1', name: 'Goliath', kind: 'passive',
      effects: [
        { id: 'size', label: 'Increased size with maximum health', grade: 'C', type: 'ignored', reason: 'Cosmetic: size has no value in the fight model.' },
      ],
    },
  ],
  modelNotes: 'The value is largely a bet on how many hits you have landed; procsSoFar is that bet. The 3 s charge time before the first hit is not modelled.',
};

export default model;
