import type { ItemModel } from '../types.ts';

// Armored Advance (3174) - boots, 1200 g
// Stats: armor 35, moveSpeedFlat 45
// Item limit groups: Boots (with Chainlaced Crushers, Gluttonous Greaves, Plated Steelcaps, Immortal Path, Mercury's Treads, Spellslinger's Shoes, Ionian Boots of Lucidity, Crimson Lucidity, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3174#0 Plating: Reduces incoming damage from Attacks by 10%.
//       DamageReduction (constant) value: 10, raw: 0.1, displayMultiplier: 100
//   3174#1 Noxian Endurance (cooldown 15 s): After taking physical damage from a Champion, gain a 90-190 (lvl 1-18) + 0.08 x maxHealth:bonus physical shield for 5 seconds.
//       Cooldown (constant) value: 15
//       ShieldAmountCalc (calculation) flat: byLevel[90,90,90,90,90,90,90,90,100,110,120,130,140,150,160,170,180,190], ratios: [{"per":"maxHealth:bonus","coefficient":0.08}]
//       ShieldDuration (constant) value: 5

const model: ItemModel = {
  itemId: 3174,
  name: 'Armored Advance',
  reviewedPatch: '16.23.1',
  textHash: '04755936001a',
  tunables: {
    shieldUsed: { label: 'Share of the shield that absorbs damage', default: 0.9, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The shield only blocks physical damage and lasts 5 s. 0.9 says it is almost always used up in a fight where about half the incoming damage is physical.' },
  },
  passives: [
    {
      ref: '3174#0', name: 'Plating', kind: 'passive',
      effects: [
        { id: 'plating', label: '10% less damage from basic attacks', grade: 'B', type: 'damageReduction', percent: 10, appliesTo: 'attacks', uptime: 1, sourceKeys: ['DamageReduction'],
          notes: 'The share of incoming damage that is basic attacks comes from the scenario (physical share × 70%).' },
      ],
    },
    {
      ref: '3174#1', name: 'Noxian Endurance', kind: 'passive',
      effects: [
        {
          id: 'shield', label: 'Physical shield: 90 to 190 + 8% bonus health, every 15 s', grade: 'B', type: 'shield',
          amount: { base: [90, 90, 90, 90, 90, 90, 90, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190], ratios: [{ stat: 'bonusHealth', coeff: 0.08 }] },
          trigger: { kind: 'onTakeDamage', cooldown: 15 }, duration: 5, effectiveness: { $t: 'shieldUsed' },
          notes: 'The game constants give 90 to 190 by level; the wiki says 100 to 200. The constants are used. The shield only absorbs physical damage; the model converts it to effective health with your resistances against the whole incoming mix, a small simplification.',
          sourceKeys: ['ShieldAmountCalc', 'Cooldown', 'ShieldDuration'],
        },
      ],
    },
  ],
  modelNotes: 'Tier-3 boots: a free upgrade of Plated Steelcaps after the mid lane role quest (combine cost 0; the 1200 g shown is what the tier-2 boots cost). Over the tier-2 boots it adds 10 armor (in the stat block) and the Noxian Endurance shield, at no gold cost; Plating is the same as on Plated Steelcaps.',
};

export default model;
