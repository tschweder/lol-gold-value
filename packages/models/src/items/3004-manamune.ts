import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Manamune (3004) - legendary, 2900 g
// Stats: mana 500, attackDamage 35, abilityHaste 15
// Item limit groups: TearItems (with Tear of the Goddess, Winter's Approach, Archangel's Staff, Whispering Circlet); {29affd88} (with Muramana)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3004#0 Awe: Gain 0.02 x resource(mana):total bonus Attack Damage.
//       BonusADFromMana (calculation) flat: 0, ratios: [{"per":"resource(mana):total","coefficient":0.02}]
//   3004#1 Manaflow (cooldown 8 s): Landing Attacks and Abilities grants 3 max Mana (doubled vs. champions). / Transforms into Muramana at 360 max Mana.
//       ManaChargeAmmoCD (constant) value: 8
//       ManaChargeMaxAmmo (constant) value: 4
//       ManaPerCharge (constant) value: 3
//       MaxMana (constant) value: 360
//   hidden values: {"TakedownMana":0,"InternalCDPerCastID":6.5}

const model: ItemModel = {
  itemId: 3004,
  name: 'Manamune',
  reviewedPatch: '16.23.1',
  textHash: '27265b780379',
  tunables: {
    manaflowMana: { label: 'Average Manaflow bonus mana', default: 240, min: 0, max: 360, step: 20, unit: 'mana', help: 'Bonus maximum mana from Manaflow while the item is still Manamune. Tear of the Goddess stacks carry over, so it usually starts well above zero; at 360 it becomes Muramana.' },
  },
  referenceUsers: { ...HINT.manaAttacker, include: ['Ezreal', 'Jayce', 'Smolder'] },
  passives: [
    {
      ref: '3004#0', name: 'Awe', kind: 'passive',
      effects: [
        {
          id: 'ad-from-mana', label: 'Bonus AD equal to 2% of max mana', grade: 'A', type: 'stat',
          stats: { attackDamage: { ratios: [{ stat: 'maxMana', coeff: 0.02 }] } }, uptime: 1,
          notes: 'Max mana here is your base mana, the item\'s own 500, the Manaflow stacks and any other mana you own. Nothing for champions without mana.',
          sourceKeys: ['BonusADFromMana'],
        },
      ],
    },
    {
      ref: '3004#1', name: 'Manaflow', kind: 'passive', uniqueGroup: 'Manaflow',
      effects: [
        {
          id: 'mana-stacks', label: 'Up to 360 bonus mana from landing attacks and abilities', grade: 'B', type: 'stat',
          stats: { mana: 1 }, uptime: 1, stacks: { max: 360, average: { $t: 'manaflowMana' } },
          notes: 'One charge every 8 s (4 held); a charge gives 3 mana, 6 against champions. The average is a tunable because the stacks build over the game. Awe reads this mana too (2% of it as attack damage): the engine applies flat grants before ratio grants, so that share shows on the Awe line.',
          sourceKeys: ['ManaPerCharge', 'ManaChargeAmmoCD', 'ManaChargeMaxAmmo', 'MaxMana', 'BonusADFromMana'],
        },
        { id: 'transform', label: 'Transforms into Muramana at 360 mana', grade: 'C', type: 'ignored', reason: 'Quest text. Muramana (3042) is a separate row that values the finished item; this row values the item while it is still stacking.' },
      ],
    },
  ],
  modelNotes: 'The transformation into Muramana (1000 mana and the Shock passive) is not credited here: compare with the Muramana row for the finished item.',
};

export default model;
