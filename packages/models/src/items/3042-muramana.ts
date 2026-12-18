import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Muramana (3042) - legendary, 2900 g
// Stats: mana 1000, attackDamage 35, abilityHaste 15
// Item limit groups: {29affd88} (with Manamune)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3042#0 Awe: Gain 0.02 x resource(mana):total bonus Attack Damage.
//       BonusADFromMana (calculation) flat: 0, ratios: [{"per":"resource(mana):total","coefficient":0.02}]
//   3042#1 Shock: Attacks against champions deal 0.012 x resource(mana):total bonus physical damage On-Hit. / Damaging Abilities against champions deal 0.04 x resource(mana):total (melee) / 0.03 x resource(mana):total (ranged) bonus physical damage.
//       OnHitDamage (calculation) flat: 0, ratios: [{"per":"resource(mana):total","coefficient":0.012}]
//       MeleeItemCalcValue (calculation) flat: 0, ratios: [{"per":"resource(mana):total","coefficient":0.04}]
//       RangedItemCalcValue (calculation) flat: 0, ratios: [{"per":"resource(mana):total","coefficient":0.03}]
//   hidden values: {"BonusADManaRatioTOOLTIPONLY":0.02,"OnHitManaRatioTOOLTIPONLY":0.012,"AbilityManaRatioRangedTOOLTIPONLY":0.03,"AbilityTADRatio":0,"PerCastIDLockout":6.5,"AbilityManaRatioMeleeTOOLTIPONLY":0.04}

const model: ItemModel = {
  itemId: 3042,
  name: 'Muramana',
  reviewedPatch: '16.23.1',
  textHash: 'f9c2c4ed0248',
  referenceUsers: { ...HINT.manaAttacker, include: ['Ezreal', 'Jayce', 'Smolder'] },
  passives: [
    {
      ref: '3042#0', name: 'Awe', kind: 'passive',
      effects: [
        {
          id: 'ad-from-mana', label: 'Bonus AD equal to 2% of max mana', grade: 'A', type: 'stat',
          stats: { attackDamage: { ratios: [{ stat: 'maxMana', coeff: 0.02 }] } }, uptime: 1,
          notes: 'Max mana includes the item\'s own 1000 (20 AD from the item alone) plus your base mana and any other mana you own.',
          sourceKeys: ['BonusADFromMana'],
        },
      ],
    },
    {
      ref: '3042#1', name: 'Shock', kind: 'passive',
      effects: [
        {
          id: 'shock-attack', label: 'Attacks: 1.2% of max mana physical damage on hit', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'maxMana', coeff: 0.012 }] },
          trigger: { kind: 'onHit' },
          notes: 'Abilities that apply on-hit effects are counted here and again under the ability part; in the game such a hit applies Shock only once, as an ability.',
          sourceKeys: ['OnHitDamage'],
        },
        {
          id: 'shock-ability', label: 'Damaging abilities: 4% (melee) / 3% (ranged) of max mana physical damage', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'maxMana', coeff: 0.04, rangedCoeff: 0.03 }] },
          trigger: { kind: 'onAbilityHit', perTarget: true, perCast: true },
          notes: 'Once per ability cast and champion hit: the same cast cannot apply it to the same target again for 6.5 s, so a damage-over-time ability counts once per cast (`perCast`).',
          sourceKeys: ['MeleeItemCalcValue', 'RangedItemCalcValue', 'PerCastIDLockout'],
        },
      ],
    },
  ],
  modelNotes: 'This row is the transformed item; the stacking journey belongs to Manamune. Shock only works against champions, which is the only case the fight model has.',
};

export default model;
