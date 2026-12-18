import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Whispering Circlet (2526) - legendary, 2250 g
// Stats: health 200, mana 300, baseManaRegenPercent 75, healShieldPowerPercent 8
// Item limit groups: TearItems (with Tear of the Goddess, Winter's Approach, Archangel's Staff, Manamune); {f842a497} (with Diadem of Songs)
//
// Passive texts and bin values (data/research/sr-items.json):
//   2526#0 Harmony: Gain 0.005 x resource(mana):bonus% Heal and Shield Power.
//       BonusHSPCalc (calculation) flat: 0, ratios: [{"per":"resource(mana):bonus","coefficient":0.005}]
//   2526#1 Manaflow (cooldown 8 s): Landing Abilities grants 4 max Mana (doubled vs. champions). / Transforms into Diadem of Songs at 360 max Mana.
//       ManaChargeAmmoCD (constant) value: 8
//       ManaChargeMaxAmmo (constant) value: 5
//       ManaPerCharge (constant) value: 4
//       MaxMana (constant) value: 360
//   hidden values: {"InternalCDPerCastID":6.5}

const model: ItemModel = {
  itemId: 2526,
  name: 'Whispering Circlet',
  reviewedPatch: '16.23.1',
  textHash: 'e52c6e556908',
  tunables: {
    manaflowMana: { label: 'Average Manaflow bonus mana', default: 180, min: 0, max: 360, step: 20, unit: 'mana', help: 'Bonus maximum mana from Manaflow while the item is still Whispering Circlet. Tear of the Goddess stacks carry over; at 360 it becomes Diadem of Songs. 180 = bought with few stacks and halfway on average.' },
  },
  referenceUsers: HINT.enchanter,
  passives: [
    {
      ref: '2526#0', name: 'Harmony', kind: 'passive',
      effects: [
        {
          id: 'hsp-from-mana', label: 'Heal and shield power equal to 0.5% of bonus mana', grade: 'A', type: 'stat',
          stats: { healShieldPowerPercent: { ratios: [{ stat: 'bonusMana', coeff: 0.005 }] } }, uptime: 1,
          notes: 'Bonus mana includes the item\'s own 300 (1.5%). Valued alone, the Manaflow stacks are not on the stat sheet, so their share (0.9% at 180 mana) is not included here. Nothing for champions without mana.',
          sourceKeys: ['BonusHSPCalc'],
        },
      ],
    },
    {
      ref: '2526#1', name: 'Manaflow', kind: 'passive', uniqueGroup: 'Manaflow',
      effects: [
        {
          id: 'mana-stacks', label: 'Up to 360 bonus mana from landing abilities', grade: 'B', type: 'stat',
          stats: { mana: 1 }, uptime: 1, stacks: { max: 360, average: { $t: 'manaflowMana' } },
          notes: 'One charge every 8 s (5 held); a charge gives 4 mana, 8 against champions. The average is a tunable because the stacks build over the game.',
          sourceKeys: ['ManaPerCharge', 'ManaChargeAmmoCD', 'ManaChargeMaxAmmo', 'MaxMana'],
        },
        { id: 'transform', label: 'Transforms into Diadem of Songs at 360 mana', grade: 'C', type: 'ignored', reason: 'Quest text. Diadem of Songs (2530) is a separate row that values the finished item; this row values the item while it is still stacking.' },
      ],
    },
  ],
  modelNotes: 'The transformation into Diadem of Songs (1000 mana, 100% mana regen, the Consonance heal) is not credited here: compare with the Diadem of Songs row for the finished item.',
};

export default model;
