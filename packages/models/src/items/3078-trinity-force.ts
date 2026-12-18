import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Trinity Force (3078) - legendary, 3333 g
// Stats: health 333, attackDamage 36, attackSpeedPercent 30, abilityHaste 15
// Item limit groups: {8b55a7b3} (with Bloodsong, Dusk and Dawn, Iceborn Gauntlet, Sheen, Essence Reaver, Lich Bane)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3078#0 Spellblade (cooldown 1.5 s): After using an Ability, your next Attack deals 2 x attackDamage:base bonus physical damage On-Hit.
//       Cooldown (constant) value: 1.5
//       SpellbladeDamage (calculation) flat: 0, ratios: [{"per":"attackDamage:base","coefficient":2}]
//   3078#1 Quicken: Attacking grants 20 Move Speed for 2 seconds.
//       MoveSpeedBonus (constant) value: 20
//       MSDuration (constant) value: 2
//   hidden values: {"SpellbladeCooldown":1.5}

const model: ItemModel = {
  itemId: 3078,
  name: 'Trinity Force',
  reviewedPatch: '16.23.1',
  textHash: '6c9d975a8844',
  tunables: {
    quickenUptime: { label: 'Quicken uptime', default: 0.7, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the fight within 2 s of your last basic attack.' },
  },
  referenceUsers: { ...HINT.fighter, include: ['Camille', 'Jax', 'Irelia', 'Nasus'] },
  passives: [
    {
      ref: '3078#0', name: 'Spellblade', kind: 'passive', uniqueGroup: 'Spellblade',
      effects: [
        {
          id: 'spellblade', label: 'Spellblade: 200% base AD on the next attack', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'baseAd', coeff: 2 }] },
          trigger: { kind: 'spellblade', cooldown: 1.5 },
          sourceKeys: ['SpellbladeDamage', 'Cooldown'],
        },
      ],
    },
    {
      ref: '3078#1', name: 'Quicken', kind: 'passive',
      effects: [
        { id: 'move-speed', label: '20 move speed after attacking', grade: 'B', type: 'stat', stats: { moveSpeedFlat: 20 }, uptime: { $t: 'quickenUptime' }, sourceKeys: ['MoveSpeedBonus', 'MSDuration'], combatOnly: true },
      ],
    },
  ],
};

export default model;
