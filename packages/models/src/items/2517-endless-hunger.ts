import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Endless Hunger (2517) - legendary, 3100 g
// Stats: attackDamage 65, omnivampPercent 5, tenacityPercent 20
//
// Passive texts and bin values (data/research/sr-items.json):
//   2517#0 Famine: Gain 5 + 0.13 x attackDamage:bonus (melee) / 5 + 0.1 x attackDamage:bonus (ranged) Ability Haste.
//       HasteFromAD (meleeRangedSplit) melee: [{"key":"HasteFromADMelee","kind":"calculation","flat":5,"ratios":[{"per":"attackDamage:bonus","coefficient":0.13}]}], ranged{0: {"key":"HasteFromADRanged","kind":"calculation","flat":5,"ratios":[{"per":"attackDamage:bonus","coefficient":0.1}]}}
//   2517#1 Feast: When a champion that you damaged within 3 seconds dies, gain 15% Omnivamp for 8 seconds.
//       TakedownWindow (constant) value: 3
//       OmnivampOnTakedown (constant) value: 15, raw: 0.15, displayMultiplier: 100
//       OmnivampDuration (constant) value: 8

const model: ItemModel = {
  itemId: 2517,
  name: 'Endless Hunger',
  reviewedPatch: '16.23.1',
  textHash: '288873ae3c24',
  tunables: {
    feastUptime: { label: 'Feast uptime', default: 0.3, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the fight you spend with the 15% omnivamp, which lasts 8 s after a takedown. 0.3 = the first kill comes about two thirds into the fight and you keep fighting for 3 more seconds.' },
  },
  referenceUsers: HINT.fighter,
  passives: [
    {
      ref: '2517#0', name: 'Famine', kind: 'passive',
      effects: [
        {
          id: 'haste', label: 'Ability haste: 5 + 13% (melee) / 10% (ranged) of bonus AD', grade: 'A', type: 'stat',
          stats: { abilityHaste: { base: 5, ratios: [{ stat: 'bonusAd', coeff: 0.13, rangedCoeff: 0.1 }] } }, uptime: 1,
          notes: 'Bonus AD includes the item\'s own 65. In a build every other AD item raises it further.',
          sourceKeys: ['HasteFromADMelee', 'HasteFromADRanged'],
        },
      ],
    },
    {
      ref: '2517#1', name: 'Feast', kind: 'passive',
      effects: [
        {
          id: 'omnivamp', label: '15% omnivamp for 8 s after a takedown', grade: 'B', type: 'stat',
          stats: { omnivampPercent: 15 }, uptime: { $t: 'feastUptime' },
          notes: 'Only active after an enemy champion you damaged within 3 s has died, so it does nothing in the first part of a fight and nothing in a fight without a kill.',
          sourceKeys: ['OmnivampOnTakedown', 'OmnivampDuration', 'TakedownWindow'],
        },
      ],
    },
  ],
};

export default model;
