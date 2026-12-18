import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Winter's Approach (3119) - legendary, 2400 g
// Stats: health 550, mana 500, abilityHaste 15
// Item limit groups: TearItems (with Tear of the Goddess, Archangel's Staff, Manamune, Whispering Circlet); 3121 (with Fimbulwinter)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3119#0 Awe: Gain 0.15 x resource(mana):bonus Health.
//       BonusHPFromMana (calculation) flat: 0, ratios: [{"per":"resource(mana):bonus","coefficient":0.15}]
//   3119#1 Manaflow (cooldown 8 s): Landing Attacks and Abilities grant 3 max Mana (doubled vs. champions). / Transforms into Fimbulwinter at 360 max Mana.
//       ManaChargeAmmoCD (constant) value: 8
//       ManaChargeMaxAmmo (constant) value: 4
//       ManaPerCharge (constant) value: 3
//       MaxMana (constant) value: 360
//   hidden values: {"InternalCDPerCastID":6.5}

const model: ItemModel = {
  itemId: 3119,
  name: "Winter's Approach",
  reviewedPatch: '16.23.1',
  textHash: 'ccc46975ba6d',
  tunables: {
    manaflowMana: { label: 'Average Manaflow mana', default: 180, min: 0, max: 360, step: 30, unit: 'mana', help: 'Bonus mana from Manaflow while the item is still Winter\'s Approach. It climbs from 0 to 360 (one charge every 8 s, 3 mana per charge, 6 against champions: about 8 to 16 minutes), then the item becomes Fimbulwinter. 180 is the halfway point.' },
  },
  referenceUsers: HINT.manaTank,
  passives: [
    {
      ref: '3119#0', name: 'Awe', kind: 'passive',
      effects: [
        {
          id: 'mana-to-health', label: 'Health equal to 15% of bonus mana', grade: 'A', type: 'stat',
          stats: { health: { ratios: [{ stat: 'bonusMana', coeff: 0.15 }] } }, uptime: 1,
          notes: "Bonus mana includes the item's own 500 (75 health). Nothing for champions without mana.",
          sourceKeys: ['BonusHPFromMana'],
        },
      ],
    },
    {
      ref: '3119#1', name: 'Manaflow', kind: 'passive', uniqueGroup: 'Manaflow',
      effects: [
        {
          id: 'manaflow', label: 'Manaflow: up to 360 bonus mana', grade: 'B', type: 'stat',
          stats: { mana: { $t: 'manaflowMana' } }, uptime: 1,
          sourceKeys: ['ManaPerCharge', 'ManaChargeAmmoCD', 'ManaChargeMaxAmmo', 'MaxMana'],
        },
        { id: 'transform', label: 'Transforms into Fimbulwinter at 360 Manaflow mana', grade: 'C', type: 'ignored', reason: 'Fimbulwinter is valued as its own item (3121); this row is the item before the transformation.' },
      ],
    },
  ],
  modelNotes: 'The option value of the transformation (Fimbulwinter costs nothing extra) is not counted here. When the item is valued on its own, Awe does not see the Manaflow mana (27 health at the default 180 mana, about 70 g); in a build it does. Awe is left without a unique group: the other Awe items convert mana into different stats and are kept apart by the Tear item limit.',
};

export default model;
