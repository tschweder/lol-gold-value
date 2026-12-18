import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Iceborn Gauntlet (6662) - legendary, 2900 g
// Stats: health 300, armor 50, abilityHaste 15
// Item limit groups: {8b55a7b3} (with Trinity Force, Bloodsong, Dusk and Dawn, Sheen, Essence Reaver, Lich Bane)
//
// Passive texts and bin values (data/research/sr-items.json):
//   6662#0 Spellblade (cooldown 1.5 s): After using an Ability, your next Attack deals 1.5 x attackDamage:base bonus physical damage On-Hit and creates a frost field for 2s that Slows by 25% (melee) / 12.5% (ranged).
//       Cooldown (constant) value: 1.5
//       SpellbladeDamage (calculation) flat: 0, ratios: [{"per":"attackDamage:base","coefficient":1.5}]
//       SlowFieldDuration (constant) value: 2
//       SlowAmountMeleeRangedSplit (meleeRangedSplit) melee: [{"key":"MeleeItemCalcValue","kind":"calculation","flat":25,"unit":"percent"}], ranged{0: {"key":"RangedItemCalcValue","kind":"calculation","flat":12.5,"unit":"percent"}}
//   hidden values: {"AoERadius":300,"MonsterMod":1.5,"AuraDuration":3,"SpellbladeCooldown":1.5}

const model: ItemModel = {
  itemId: 6662,
  name: 'Iceborn Gauntlet',
  reviewedPatch: '16.23.1',
  textHash: 'ace0b24d0f16',
  tunables: {
    slowGoldMelee: { label: 'Value of the frost field (melee, 25% slow)', default: 350, min: 0, max: 900, step: 25, unit: 'g', help: 'Judgment call. A 25% slow field under your target after every Spellblade attack; see the rationale on the effect.' },
    slowGoldRanged: { label: 'Value of the frost field (ranged, 12.5% slow)', default: 175, min: 0, max: 450, step: 25, unit: 'g', help: 'Judgment call. Ranged holders get half the slow; see the rationale on the effect.' },
  },
  referenceUsers: HINT.tankMelee,
  passives: [
    {
      ref: '6662#0', name: 'Spellblade', kind: 'passive', uniqueGroup: 'Spellblade',
      effects: [
        {
          id: 'spellblade', label: 'Spellblade: 150% base AD on the next attack', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'baseAd', coeff: 1.5 }] },
          trigger: { kind: 'spellblade', cooldown: 1.5 },
          sourceKeys: ['SpellbladeDamage', 'Cooldown'],
        },
        {
          id: 'frost-field-melee', label: 'Frost field: 25% slow for 2 s (melee)', grade: 'C', type: 'utility', kind: 'slow', appliesTo: 'melee', estimateGold: { $t: 'slowGoldMelee' },
          rationale: 'A 25% slow on an enemy moving at about 390 is a 98 move speed swing; bought as flat move speed (12 g per point) that is about 1170 g if it were permanent. About three Spellblade attacks in a 10 s fight each leave a 2 s field, so it is up for about 60% of the fight (× 0.6), and half of what move speed is bought for is crossing the map, which a slow does not give (× 0.5): about 350 g. The 300 radius field can slow more than one enemy; enemies can also walk out of it.',
          sourceKeys: ['SlowAmountMeleeRangedSplit', 'SlowFieldDuration', 'AoERadius'],
        },
        {
          id: 'frost-field-ranged', label: 'Frost field: 12.5% slow for 2 s (ranged)', grade: 'C', type: 'utility', kind: 'slow', appliesTo: 'ranged', estimateGold: { $t: 'slowGoldRanged' },
          rationale: 'Half of the melee estimate, because ranged holders slow by 12.5% instead of 25%: a 49 move speed swing (about 585 g of flat move speed at 12 g per point) × 0.6 field uptime × 0.5 for the map-movement half of move speed that a slow does not give: about 175 g.',
          sourceKeys: ['SlowAmountMeleeRangedSplit', 'SlowFieldDuration', 'AoERadius'],
        },
      ],
    },
  ],
  modelNotes: 'The slow estimate does not follow the number of Spellblade procs the champion actually gets (the damage does). Bonus damage to monsters (hidden MonsterMod) is ignored.',
};

export default model;
