import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Lich Bane (3100) - legendary, 2900 g
// Stats: abilityPower 100, abilityHaste 10, moveSpeedPercent 6
// Item limit groups: {8b55a7b3} (with Trinity Force, Bloodsong, Dusk and Dawn, Iceborn Gauntlet, Sheen, Essence Reaver)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3100#0 Spellblade (cooldown 1.5 s): After using an Ability, your next Attack within 10 seconds gains 50% Attack Speed and deals 0.75 x attackDamage:base + 0.45 x abilityPower:total bonus magic damage On-Hit.
//       Cooldown (constant) value: 1.5
//       SpellBladeDuration (constant) value: 10
//       SheenASBuff (constant) value: 50, raw: 0.5, displayMultiplier: 100
//       SpellbladeDamage (calculation) flat: 0, ratios: [{"per":"attackDamage:base","coefficient":0.75},{"per":"abilityPower:total","coefficient":0.45}]
//   hidden values: {"SpellbladeCooldown":1.5}

const model: ItemModel = {
  itemId: 3100,
  name: 'Lich Bane',
  reviewedPatch: '16.23.1',
  textHash: '903bab03669e',
  tunables: {
    attackSpeedUptime: { label: 'Spellblade attack speed uptime', default: 0.2, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'The 50% attack speed lasts from casting an ability until the empowered attack lands. Attacking right after each spell keeps it up about 0.5 s per proc: about 20% of a fight with four procs.' },
  },
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '3100#0', name: 'Spellblade', kind: 'passive', uniqueGroup: 'Spellblade',
      effects: [
        {
          id: 'spellblade', label: 'Spellblade: 75% base AD (+45% AP) magic damage on the next attack', grade: 'B', type: 'damage', damageType: 'magic',
          amount: { ratios: [{ stat: 'baseAd', coeff: 0.75 }, { stat: 'ap', coeff: 0.45 }] },
          trigger: { kind: 'spellblade', cooldown: 1.5 },
          notes: 'Ability power in the ratio includes the item\'s own 100.',
          sourceKeys: ['SpellbladeDamage', 'Cooldown', 'SpellBladeDuration'],
        },
        {
          id: 'attack-speed', label: '50% attack speed while the empowered attack is ready', grade: 'B', type: 'stat',
          stats: { attackSpeedPercent: 50 }, uptime: { $t: 'attackSpeedUptime' },
          notes: 'The buff ends when the empowered attack hits, so its main use is to get that attack out sooner.',
          sourceKeys: ['SheenASBuff', 'SpellBladeDuration'],
        },
      ],
    },
  ],
};

export default model;
