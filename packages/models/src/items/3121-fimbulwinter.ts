import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Fimbulwinter (3121) - legendary, 2400 g
// Stats: health 550, mana 1000, abilityHaste 15
// Item limit groups: 3121 (with Winter's Approach)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3121#0 Awe: Gain 0.15 x resource(mana):bonus Health.
//       BonusHPFromMana (calculation) flat: 0, ratios: [{"per":"resource(mana):bonus","coefficient":0.15}]
//   3121#1 Everlasting (cooldown 8 s): Immobilizing or Slowing (Melee only) an enemy champion grants a Shield that absorbs 100 plus 4.5% current Mana damage for 3 seconds. / The Shield is increased by 80% if more than one enemy is nearby.
//       Cooldown (constant) value: 8
//       ShieldBase (calculation) flat: 100
//       CurrentManaShieldRatio (constant) value: 4.5, raw: 0.045, displayMultiplier: 100
//       ShieldDuration (constant) value: 3
//       Multiplier (constant) value: 80, raw: 0.8, displayMultiplier: 100

const model: ItemModel = {
  itemId: 3121,
  name: 'Fimbulwinter',
  reviewedPatch: '16.23.1',
  textHash: '5101008610a5',
  tunables: {
    shieldUsed: { label: 'Share of the Everlasting shield you get', default: 0.8, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The mana part of the shield uses your current mana, which is below your maximum in a fight, and the shield lasts only 3 s. 0.8 is about 70% mana and a shield that is nearly always broken.' },
    crowdShare: { label: 'Share of shields with 2+ enemies nearby', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share', help: 'How often more than one enemy champion is within 1200 units when the shield triggers (it is then 80% larger), times the share of it you get to use. Team fights: 0.8. Side lane duels: 0.' },
  },
  referenceUsers: HINT.manaTank,
  passives: [
    {
      ref: '3121#0', name: 'Awe', kind: 'passive',
      effects: [
        {
          id: 'mana-to-health', label: 'Health equal to 15% of bonus mana', grade: 'A', type: 'stat',
          stats: { health: { ratios: [{ stat: 'bonusMana', coeff: 0.15 }] } }, uptime: 1,
          notes: "Bonus mana includes the item's own 1000 (150 health). Nothing for champions without mana.",
          sourceKeys: ['BonusHPFromMana'],
        },
      ],
    },
    {
      ref: '3121#1', name: 'Everlasting', kind: 'passive',
      effects: [
        {
          id: 'shield', label: 'Shield of 100 (+4.5% mana) after immobilising or slowing', grade: 'B', type: 'shield',
          amount: { base: 100, ratios: [{ stat: 'maxMana', coeff: 0.045 }] },
          trigger: { kind: 'onImmobilize', cooldown: 8 }, duration: 3, effectiveness: { $t: 'shieldUsed' },
          notes: 'The game uses current mana; the schema only has maximum mana, so the difference is inside the tunable. The trigger count is the engine\'s estimate of immobilising effects per fight by archetype, limited by the 8 s cooldown; slows (which also trigger it for melee holders) are not counted separately.',
          sourceKeys: ['ShieldBase', 'CurrentManaShieldRatio', 'ShieldDuration', 'Cooldown'],
        },
        {
          id: 'shield-crowd', label: 'Shield is 80% larger with more than one enemy nearby', grade: 'B', type: 'shield',
          // 80% (Multiplier) of the base shield: 80 + 3.6% mana
          amount: { base: 80, ratios: [{ stat: 'maxMana', coeff: 0.036 }] },
          trigger: { kind: 'onImmobilize', cooldown: 8 }, duration: 3, effectiveness: { $t: 'crowdShare' },
          sourceKeys: ['Multiplier', 'ShieldBase', 'CurrentManaShieldRatio'],
        },
      ],
    },
  ],
  modelNotes: 'Transformed item: the Manaflow stacking belongs to Winter\'s Approach. Awe is left without a unique group (see Winter\'s Approach).',
};

export default model;
