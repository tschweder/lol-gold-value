import type { ItemModel } from '../types.ts';

// Sheen (3057) - epic, 900 g
// Stats: abilityHaste 10
// Item limit groups: {8b55a7b3} (with Trinity Force, Bloodsong, Dusk and Dawn, Iceborn Gauntlet, Essence Reaver, Lich Bane)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3057#0 Spellblade (cooldown 1.5 s): After using an Ability, your next Attack deals 1 x attackDamage:base bonus physical damage On-Hit.
//       Cooldown (constant) value: 1.5
//       SpellbladeDamage (calculation) flat: 0, ratios: [{"per":"attackDamage:base","coefficient":1}]
//   hidden values: {"SpellbladeCooldown":1.5}

const model: ItemModel = {
  itemId: 3057,
  name: 'Sheen',
  reviewedPatch: '16.23.1',
  textHash: 'd8f9f9fe0acf',
  passives: [
    {
      ref: '3057#0', name: 'Spellblade', kind: 'passive', uniqueGroup: 'Spellblade',
      effects: [
        {
          id: 'spellblade', label: 'Spellblade: 100% base AD on the next attack', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'baseAd', coeff: 1 }] },
          trigger: { kind: 'spellblade', cooldown: 1.5 },
          sourceKeys: ['SpellbladeDamage', 'Cooldown'],
        },
      ],
    },
  ],
};

export default model;
