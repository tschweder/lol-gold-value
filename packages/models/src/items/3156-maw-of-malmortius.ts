import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Maw of Malmortius (3156) - legendary, 3100 g
// Stats: attackDamage 60, magicResist 40, abilityHaste 15
// Item limit groups: LifelineItems (with Hexdrinker, Protoplasm Harness, Sterak's Gage, Seraph's Embrace, Immortal Shieldbow, Archangel's Staff)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3156#0 Lifeline (cooldown 90 s): Taking magic damage that would reduce your Health below 30% grants a 200 + 1.5 x attackDamage:bonus (melee) / 150 + 1.125 x attackDamage:bonus (ranged) magic damage Shield for 3 seconds and 10% Omnivamp until end of combat.
//       Cooldown (constant) value: 90
//       LowHealthThreshold (constant) value: 30, raw: 0.3, displayMultiplier: 100
//       MeleeItemCalcValue (calculation) flat: 200, ratios: [{"per":"attackDamage:bonus","coefficient":1.5}]
//       RangedItemCalcValue (calculation) flat: 150, ratios: [{"per":"attackDamage:bonus","coefficient":1.125}]
//       ShieldDuration (constant) value: 3
//       BuffVamp (constant) value: 10, raw: 0.1, displayMultiplier: 100
//   hidden values: {"BuffDuration":5,"BuffExtension":3}

const model: ItemModel = {
  itemId: 3156,
  name: 'Maw of Malmortius',
  reviewedPatch: '16.23.1',
  textHash: '073118345a92',
  tunables: {
    shieldUsed: { label: 'Share of the Lifeline shield absorbed', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share', help: 'Convention for Lifeline shields that only absorb magic damage: the general 0.8, times 0.75 because enough magic damage has to arrive while it lasts. About 0.8 against magic burst, close to 0 against a physical team.' },
    omnivampUptime: { label: 'Omnivamp uptime', default: 0.15, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'The 10% omnivamp starts when Lifeline triggers and lasts until the end of combat: about the second half of the fights in which it triggers, a third of all fights by the Lifeline convention (0.5 x 0.33, rounded).' },
    lifelineChance: { label: 'Share of fights in which Lifeline triggers', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share of fights', help: 'Convention for every Lifeline item: in about half of your fights you drop below the threshold while the fight is still undecided. The cooldown is counted separately, against the time between fights.' },
  },
  referenceUsers: HINT.fighter,
  passives: [
    {
      ref: '3156#0', name: 'Lifeline', kind: 'passive', uniqueGroup: 'Lifeline',
      effects: [
        {
          id: 'shield', label: 'Lifeline magic shield: 200 + 150% bonus AD (melee) / 150 + 112.5% bonus AD (ranged)', grade: 'B', type: 'shield',
          amount: { base: 200, ranged: 150, ratios: [{ stat: 'bonusAd', coeff: 1.5, rangedCoeff: 1.125 }] },
          trigger: { kind: 'lifeline', cooldown: 90, chance: { $t: 'lifelineChance' } }, duration: 3, effectiveness: { $t: 'shieldUsed' },
          notes: 'Triggers when magic damage would take you below 30% health, once per 90 s. Bonus AD includes the item\'s own 60. The shield only absorbs magic damage; the engine converts it to effective health with your resistances against the whole incoming mix, which slightly undervalues it on a champion with much more magic resist than armor.',
          sourceKeys: ['MeleeItemCalcValue', 'RangedItemCalcValue', 'ShieldDuration', 'Cooldown', 'LowHealthThreshold'],
        },
        {
          id: 'omnivamp', label: '10% omnivamp after Lifeline triggers, until the end of combat', grade: 'B', type: 'stat',
          stats: { omnivampPercent: 10 }, uptime: { $t: 'omnivampUptime' },
          sourceKeys: ['BuffVamp', 'BuffDuration', 'BuffExtension'],
        },
      ],
    },
  ],
  modelNotes: 'Only one Lifeline item can be owned (item limit group); the unique group makes the same point for the passive.',
};

export default model;
