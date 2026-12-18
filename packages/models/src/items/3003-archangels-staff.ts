import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Archangel's Staff (3003) - legendary, 2900 g
// Stats: mana 600, abilityPower 70, abilityHaste 25
// Item limit groups: TearItems (with Tear of the Goddess, Winter's Approach, Manamune, Whispering Circlet); LifelineItems (with Hexdrinker, Protoplasm Harness, Maw of Malmortius, Sterak's Gage, Seraph's Embrace, Immortal Shieldbow); {2bb000ae} (with Seraph's Embrace)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3003#0 Awe: Gain Ability Power equal to 1% bonus Mana.
//       APFromMana (constant) value: 1, raw: 0.01, displayMultiplier: 100
//   3003#1 Manaflow (cooldown 8 s): Landing Abilities grants 5 max Mana (doubled vs. champions). / Transforms into Seraph's Embrace at 360 max Mana.
//       ManaChargeAmmoCD (constant) value: 8
//       ManaChargeMaxAmmo (constant) value: 5
//       ManaPerCharge (constant) value: 5
//       MaxMana (constant) value: 360
//   hidden values: {"InternalCDPerCastID":6.5}

const model: ItemModel = {
  itemId: 3003,
  name: "Archangel's Staff",
  reviewedPatch: '16.23.1',
  textHash: '8406ac89ac9e',
  tunables: {
    manaflowMana: { label: 'Average Manaflow bonus mana', default: 240, min: 0, max: 360, step: 20, unit: 'mana', help: 'Bonus maximum mana from Manaflow while the item is still Archangel\'s Staff. Tear of the Goddess stacks carry over, so it usually starts well above zero; at 360 it becomes Seraph\'s Embrace.' },
  },
  referenceUsers: HINT.manaMage,
  passives: [
    {
      ref: '3003#0', name: 'Awe', kind: 'passive',
      effects: [
        {
          id: 'ap-from-mana', label: 'Ability power equal to 1% of bonus mana', grade: 'A', type: 'stat',
          stats: { abilityPower: { ratios: [{ stat: 'bonusMana', coeff: 0.01 }] } }, uptime: 1,
          notes: 'Counted on the item\'s own 600 mana and the rest of your bonus mana. The 1% of the Manaflow stacks is counted on the Manaflow effect. Nothing for champions without mana.',
          sourceKeys: ['APFromMana'],
        },
      ],
    },
    {
      ref: '3003#1', name: 'Manaflow', kind: 'passive', uniqueGroup: 'Manaflow',
      effects: [
        {
          id: 'mana-stacks', label: 'Up to 360 bonus mana from landing abilities', grade: 'B', type: 'stat',
          stats: { mana: 1 }, uptime: 1, stacks: { max: 360, average: { $t: 'manaflowMana' } },
          notes: 'One charge every 8 s (5 held); a charge gives 5 mana, 10 against champions. The average is a tunable because the stacks build over the game. Awe reads this mana too (1% of it as ability power): the engine applies flat grants before ratio grants, so that share shows on the Awe line.',
          sourceKeys: ['ManaPerCharge', 'ManaChargeAmmoCD', 'ManaChargeMaxAmmo', 'MaxMana', 'APFromMana'],
        },
        { id: 'transform', label: 'Transforms into Seraph\'s Embrace at 360 mana', grade: 'C', type: 'ignored', reason: 'Quest text. Seraph\'s Embrace (3040) is a separate row that values the finished item; this row values the item while it is still stacking.' },
      ],
    },
  ],
  modelNotes: 'The transformation into Seraph\'s Embrace (doubled Awe ratio, 1000 mana, the Lifeline shield) is not credited here: compare with the Seraph\'s Embrace row for the finished item.',
};

export default model;
