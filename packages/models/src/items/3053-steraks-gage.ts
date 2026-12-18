import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Sterak's Gage (3053) - legendary, 3200 g
// Stats: health 400, tenacityPercent 20
// Item limit groups: LifelineItems (with Hexdrinker, Protoplasm Harness, Maw of Malmortius, Seraph's Embrace, Immortal Shieldbow, Archangel's Staff)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3053#0 The Claws that Catch: Gain 0.5 x attackDamage:base bonus Attack Damage.
//       BonusAD (calculation) flat: 0, ratios: [{"per":"attackDamage:base","coefficient":0.5}]
//   3053#1 Lifeline (cooldown 90 s): Taking damage that would reduce your Health below 30% grants a 0.6 x maxHealth:bonus decaying Shield for 4.5 seconds.
//       Cooldown (constant) value: 90
//       LowHealthThreshold (constant) value: 30, raw: 0.3, displayMultiplier: 100
//       ShieldSize (calculation) flat: 0, ratios: [{"per":"maxHealth:bonus","coefficient":0.6}]
//       ShieldDuration (constant) value: 4.5
//   hidden values: {"HealthPercent":0.1,"HealPercent":0.02,"RangedEffectiveness":0.6,"ReductionAmount":0.5,"HealDuration":5,"TimeBeforeDecay":0.75,"TenacityDuration":8,"SizeIncrease":0.1,"TenacityAmount":0}

const model: ItemModel = {
  itemId: 3053,
  name: "Sterak's Gage",
  reviewedPatch: '16.23.1',
  textHash: '0e7b1d75e2db',
  tunables: {
    shieldUsed: { label: 'Share of the Lifeline shield absorbed', default: 0.8, min: 0, max: 1, step: 0.05, unit: 'share', help: 'Convention for every Lifeline shield: at that health you are being focused, so most of it absorbs damage; 0.8 allows for fights that end, or enemies that back off, before it is used up.' },
    lifelineChance: { label: 'Share of fights in which Lifeline triggers', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share of fights', help: 'Convention for every Lifeline item: in about half of your fights you drop below the threshold while the fight is still undecided. The cooldown is counted separately, against the time between fights.' },
  },
  referenceUsers: HINT.fighterMelee,
  passives: [
    {
      ref: '3053#0', name: 'The Claws that Catch', kind: 'passive',
      effects: [
        { id: 'bonus-ad', label: 'Bonus AD equal to 50% of base AD', grade: 'A', type: 'stat', stats: { attackDamage: { ratios: [{ stat: 'baseAd', coeff: 0.5 }] } }, uptime: 1, sourceKeys: ['BonusAD'] },
      ],
    },
    {
      ref: '3053#1', name: 'Lifeline', kind: 'passive', uniqueGroup: 'Lifeline',
      effects: [
        {
          id: 'shield', label: 'Lifeline shield: 60% of bonus health', grade: 'B', type: 'shield',
          amount: { ratios: [{ stat: 'bonusHealth', coeff: 0.6 }] },
          trigger: { kind: 'lifeline', cooldown: 90, chance: { $t: 'lifelineChance' } }, duration: 4.5, effectiveness: { $t: 'shieldUsed' },
          notes: 'Triggers below 30% health, once per 90 s. Bonus health includes the item\'s own 400.',
          sourceKeys: ['ShieldSize', 'ShieldDuration', 'Cooldown', 'LowHealthThreshold', 'TimeBeforeDecay'],
        },
      ],
    },
  ],
};

export default model;
