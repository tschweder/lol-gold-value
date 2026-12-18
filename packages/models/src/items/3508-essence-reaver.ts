import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Essence Reaver (3508) - legendary, 3050 g
// Stats: attackDamage 50, critChancePercent 25, abilityHaste 20
// Item limit groups: {8b55a7b3} (with Trinity Force, Bloodsong, Dusk and Dawn, Iceborn Gauntlet, Sheen, Lich Bane)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3508#0 Spellblade (cooldown 1.5 s): After using an Ability, your next Attack deals 1.25 x attackDamage:base + 50 x critChance:total bonus physical damage and grants 0.625 x attackDamage:base + 25 x critChance:total Mana On-Hit.
//       Cooldown (constant) value: 1.5
//       SpellbladeDamage (calculation) flat: 0, ratios: [{"per":"attackDamage:base","coefficient":1.25},{"per":"critChance:total","coefficient":50}]
//       TotalManaRefund (calculation) flat: 0, ratios: [{"per":"attackDamage:base","coefficient":0.625},{"per":"critChance:total","coefficient":25}]
//   hidden values: {"FlatManaRefund":15,"ManaRefundRatio":0.15,"SpellbladeCooldown":1.5}

const model: ItemModel = {
  itemId: 3508,
  name: 'Essence Reaver',
  reviewedPatch: '16.23.1',
  textHash: '2aacac4408d1',
  referenceUsers: HINT.manaAttacker,
  passives: [
    {
      ref: '3508#0', name: 'Spellblade', kind: 'passive', uniqueGroup: 'Spellblade',
      effects: [
        {
          id: 'spellblade', label: 'Spellblade: 125% base AD (+ up to 50 with crit chance) on the next attack', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'baseAd', coeff: 1.25 }, { stat: 'critChance', coeff: 50 }] },
          trigger: { kind: 'spellblade', cooldown: 1.5 },
          notes: 'The crit part is 0.5 damage per 1% critical strike chance (50 at 100%), counting the item\'s own 25%.',
          sourceKeys: ['SpellbladeDamage', 'Cooldown'],
        },
        {
          id: 'mana', label: 'Spellblade restores mana: 62.5% base AD (+ up to 25 with crit chance)', grade: 'B', type: 'resource',
          manaRestore: { ratios: [{ stat: 'baseAd', coeff: 0.625 }, { stat: 'critChance', coeff: 25 }] },
          trigger: { kind: 'spellblade', cooldown: 1.5 },
          notes: 'Half of the Spellblade damage, per proc. Only procs inside the fight are counted; procs on minions between fights restore mana too. The game files also carry an older flat refund (15 + 15%) that the tooltip calculation does not use. Worth nothing to champions without mana.',
          sourceKeys: ['TotalManaRefund'],
        },
      ],
    },
  ],
};

export default model;
