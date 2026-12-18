import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Riftmaker (4633) - legendary, 3100 g
// Stats: health 350, abilityPower 70, abilityHaste 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   4633#0 Void Corruption: For each second in combat with enemy champions, deal 2% bonus damage, up to 8%. At maximum strength, gain 10% (melee) / 6% (ranged) Omnivamp.
//       EternityDamageIncreasePerSecond (constant) value: 2, raw: 0.02, displayMultiplier: 100
//       EternityDamageIncreaseMax (constant) value: 8, raw: 0.08, displayMultiplier: 100
//       MeleeItemCalcValue (calculation) flat: 10, unit: "percent"
//       RangedItemCalcValue (calculation) flat: 6, unit: "percent"
//   4633#1 Void Infusion: Gain 2% of your bonus Health as Ability Power.
//       HealthToAPConversionPercent (constant) value: 2, raw: 0.02, displayMultiplier: 100
//   hidden values: {"SecondsInCombat":4,"BuffCounterDuration":4,"MaxAPMultiplier":0.05}

const model: ItemModel = {
  itemId: 4633,
  name: 'Riftmaker',
  reviewedPatch: '16.23.1',
  textHash: 'd7f3674c77c0',
  tunables: {
    corruptionAverage: { label: 'Average Void Corruption bonus', default: 6, min: 0, max: 8, step: 0.5, unit: '%', help: 'Ramps 2% per second in combat up to 8% after 4 s. Over a 10 s fight the average is about 6%; shorter fights average less.' },
    maxStrengthUptime: { label: 'Share of the fight at maximum strength', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'The omnivamp only applies at the full 8%, which takes 4 s of combat: 6 s of a 10 s fight.' },
  },
  referenceUsers: HINT.apBruiser,
  passives: [
    {
      ref: '4633#0', name: 'Void Corruption', kind: 'passive',
      effects: [
        {
          id: 'amp', label: 'Bonus damage while in combat (up to 8%)', grade: 'B', type: 'damageAmp', percent: { $t: 'corruptionAverage' }, appliesTo: 'all', uptime: 1,
          sourceKeys: ['EternityDamageIncreasePerSecond', 'EternityDamageIncreaseMax'],
        },
        {
          id: 'omnivamp', label: '10% (melee) / 6% (ranged) omnivamp at maximum strength', grade: 'B', type: 'stat',
          stats: { omnivampPercent: { base: 10, ranged: 6 } }, uptime: { $t: 'maxStrengthUptime' },
          sourceKeys: ['MeleeItemCalcValue', 'RangedItemCalcValue', 'EternityDamageIncreaseMax'],
        },
      ],
    },
    {
      ref: '4633#1', name: 'Void Infusion', kind: 'passive',
      effects: [
        {
          id: 'ap-from-health', label: 'Ability power equal to 2% of bonus health', grade: 'A', type: 'stat',
          stats: { abilityPower: { ratios: [{ stat: 'bonusHealth', coeff: 0.02 }] } }, uptime: 1,
          notes: 'Bonus health includes the item\'s own 350 (7 ability power from the item alone).',
          sourceKeys: ['HealthToAPConversionPercent'],
        },
      ],
    },
  ],
  modelNotes: 'The hidden bin value MaxAPMultiplier (0.05) appears neither in the tooltip nor on the wiki and is not used. The wiki adds that stacks last 3 s (5 s at full strength), which is why the fight average is taken from an unbroken 10 s of combat.',
};

export default model;
