import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Dusk and Dawn (2510) - legendary, 3100 g
// Stats: health 300, abilityPower 60, attackSpeedPercent 20, abilityHaste 20
// Item limit groups: {8b55a7b3} (with Trinity Force, Bloodsong, Iceborn Gauntlet, Sheen, Essence Reaver, Lich Bane)
//
// Passive texts and bin values (data/research/sr-items.json):
//   2510#0 Spellblade (cooldown 1.5 s): After using an Ability, your next Attack deals 0.75 x attackDamage:base + 0.1 x abilityPower:total bonus magic damage and heals you for 0.1 x abilityPower:total + 0.03 x maxHealth:bonus On-Hit and then applies On-Hit effects an additional time.
//       Cooldown (constant) value: 1.5
//       SpellbladeDamage (calculation) flat: 0, ratios: [{"per":"attackDamage:base","coefficient":0.75},{"per":"abilityPower:total","coefficient":0.1}]
//       SpellbladeHealing (calculation) flat: 0, ratios: [{"per":"abilityPower:total","coefficient":0.1},{"per":"maxHealth:bonus","coefficient":0.03}]
//   hidden values: {"SpellbladeCooldown":1.5}

const model: ItemModel = {
  itemId: 2510,
  name: 'Dusk and Dawn',
  reviewedPatch: '16.23.1',
  textHash: '8bcc982eba44',
  referenceUsers: HINT.apBruiser,
  passives: [
    {
      ref: '2510#0', name: 'Spellblade', kind: 'passive', uniqueGroup: 'Spellblade',
      effects: [
        {
          id: 'spellblade', label: 'Spellblade: 75% base AD (+10% AP) magic damage on the next attack', grade: 'B', type: 'damage', damageType: 'magic',
          amount: { ratios: [{ stat: 'baseAd', coeff: 0.75 }, { stat: 'ap', coeff: 0.1 }] },
          trigger: { kind: 'spellblade', cooldown: 1.5 },
          sourceKeys: ['SpellbladeDamage', 'Cooldown'],
        },
        {
          id: 'heal', label: 'Spellblade heal: 10% AP (+3% bonus health)', grade: 'B', type: 'heal',
          amount: { ratios: [{ stat: 'ap', coeff: 0.1 }, { stat: 'bonusHealth', coeff: 0.03 }] },
          trigger: { kind: 'spellblade', cooldown: 1.5 },
          notes: 'Bonus health includes the item\'s own 300.',
          sourceKeys: ['SpellbladeHealing', 'Cooldown'],
        },
        {
          id: 'repeat-on-hit', label: 'The empowered attack applies on-hit effects a second time', grade: 'B', type: 'ignored',
          reason: 'The schema has no way to say "apply the holder\'s other on-hit effects again". On its own the item has no other on-hit effect to repeat (the Spellblade damage and heal are not repeated), so the missing value is zero in isolation and real only next to on-hit items or on-hit champion abilities (Nashor\'s Tooth, Wit\'s End, Teemo, Kayle).',
        },
      ],
    },
  ],
  modelNotes: 'The repeated on-hit application is the part of this item that is not valued (see the effect). In a build with on-hit items the true value is higher than shown: roughly one extra application of every on-hit effect per Spellblade proc.',
};

export default model;
