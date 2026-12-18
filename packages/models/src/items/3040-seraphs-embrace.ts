import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Seraph's Embrace (3040) - legendary, 2900 g
// Stats: mana 1000, abilityPower 70, abilityHaste 25
// Item limit groups: {2bb000ae} (with Archangel's Staff); LifelineItems (with Hexdrinker, Protoplasm Harness, Maw of Malmortius, Sterak's Gage, Immortal Shieldbow, Archangel's Staff)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3040#0 Awe: Gain 0.02 x resource(mana):bonus Ability Power.
//       BonusAPCalc (calculation) flat: 0, ratios: [{"per":"resource(mana):bonus","coefficient":0.02}]
//   3040#1 Lifeline (cooldown 90 s): Taking damage that would reduce your Health below 30% grants a 0.18 x resource(mana):total Shield for 3 seconds.
//       Cooldown (constant) value: 90
//       HealthThreshold (constant) value: 30, raw: 0.3, displayMultiplier: 100
//       ShieldValue (calculation) flat: 0, ratios: [{"per":"resource(mana):total","coefficient":0.18}]
//       ShieldDuration (constant) value: 3
//   hidden values: {"APFromMana":0.02,"LifelineCooldown":90}

const model: ItemModel = {
  itemId: 3040,
  name: "Seraph's Embrace",
  reviewedPatch: '16.23.1',
  textHash: '464280b15cdf',
  tunables: {
    lifelineChance: { label: 'Share of fights in which Lifeline triggers', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share of fights', help: 'Convention for every Lifeline item: in about half of your fights you drop below the threshold while the fight is still undecided. The cooldown is counted separately, against the time between fights.' },
    shieldUsed: { label: 'Share of the Lifeline shield absorbed', default: 0.8, min: 0, max: 1, step: 0.05, unit: 'share', help: 'Convention for every Lifeline shield: at that health you are being focused, so most of it absorbs damage; 0.8 allows for fights that end, or enemies that back off, before it is used up.' },
  },
  referenceUsers: HINT.manaMage,
  passives: [
    {
      ref: '3040#0', name: 'Awe', kind: 'passive',
      effects: [
        {
          id: 'ap-from-mana', label: 'Ability power equal to 2% of bonus mana', grade: 'A', type: 'stat',
          stats: { abilityPower: { ratios: [{ stat: 'bonusMana', coeff: 0.02 }] } }, uptime: 1,
          notes: 'Bonus mana includes the item\'s own 1000. Nothing for champions without mana.',
          sourceKeys: ['BonusAPCalc'],
        },
      ],
    },
    {
      ref: '3040#1', name: 'Lifeline', kind: 'passive', uniqueGroup: 'Lifeline',
      effects: [
        {
          id: 'shield', label: 'Lifeline shield: 18% of maximum mana', grade: 'B', type: 'shield',
          amount: { ratios: [{ stat: 'maxMana', coeff: 0.18 }] },
          trigger: { kind: 'lifeline', cooldown: 90, chance: { $t: 'lifelineChance' } }, duration: 3, effectiveness: { $t: 'shieldUsed' },
          notes: 'Triggers below 30% health, once per 90 s. Maximum mana includes the item\'s own 1000. Lifeline convention: triggers in half of the fights, 80% of the shield absorbs damage.',
          sourceKeys: ['ShieldValue', 'ShieldDuration', 'Cooldown', 'HealthThreshold'],
        },
      ],
    },
  ],
  modelNotes: 'This row is the finished item. The time spent stacking Archangel\'s Staff first is valued on that row.',
};

export default model;
