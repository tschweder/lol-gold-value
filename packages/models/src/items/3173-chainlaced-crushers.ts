import type { ItemModel } from '../types.ts';

// Chainlaced Crushers (3173) - boots, 1250 g
// Stats: magicResist 25, moveSpeedFlat 45, tenacityPercent 30
// Item limit groups: Boots (with Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Spellslinger's Shoes, Ionian Boots of Lucidity, Armored Advance, Crimson Lucidity, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3173#0 Noxian Persistence (cooldown 15 s): After taking magic damage from a Champion, gain a 90-190 (lvl 1-18) + 0.08 x maxHealth:bonus magic shield for 5 seconds.
//       Cooldown (constant) value: 15
//       ShieldAmountCalc (calculation) flat: byLevel[90,90,90,90,90,90,90,90,100,110,120,130,140,150,160,170,180,190], ratios: [{"per":"maxHealth:bonus","coefficient":0.08}]
//       ShieldDuration (constant) value: 5

const model: ItemModel = {
  itemId: 3173,
  name: 'Chainlaced Crushers',
  reviewedPatch: '16.23.1',
  textHash: 'e239a65055fd',
  tunables: {
    shieldUsed: { label: 'Share of the shield that absorbs damage', default: 0.9, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The shield only blocks magic damage and lasts 5 s. 0.9 says it is almost always used up in a fight where about half the incoming damage is magic.' },
  },
  passives: [
    {
      ref: '3173#0', name: 'Noxian Persistence', kind: 'passive',
      effects: [
        {
          id: 'shield', label: 'Magic shield: 90 to 190 + 8% bonus health, every 15 s', grade: 'B', type: 'shield',
          amount: { base: [90, 90, 90, 90, 90, 90, 90, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190], ratios: [{ stat: 'bonusHealth', coeff: 0.08 }] },
          trigger: { kind: 'onTakeDamage', cooldown: 15 }, duration: 5, effectiveness: { $t: 'shieldUsed' },
          notes: 'The game constants give 90 to 190 by level; the wiki says 100 to 200. The constants are used. The shield only absorbs magic damage; the model converts it to effective health with your resistances against the whole incoming mix, a small simplification.',
          sourceKeys: ['ShieldAmountCalc', 'Cooldown', 'ShieldDuration'],
        },
      ],
    },
  ],
  modelNotes: "Tier-3 boots: a free upgrade of Mercury's Treads after the mid lane role quest (combine cost 0; the 1250 g shown is what the tier-2 boots cost). Over the tier-2 boots it adds 5 magic resist (in the stat block) and the Noxian Persistence shield, at no gold cost.",
};

export default model;
