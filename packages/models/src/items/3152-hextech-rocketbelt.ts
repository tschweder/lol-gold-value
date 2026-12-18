import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Hextech Rocketbelt (3152) - legendary, 2650 g
// Stats: health 350, abilityPower 60, abilityHaste 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   3152#0 [active] Supersonic (cooldown 50 s): Dash in target direction, unleashing missiles that deal 135 + 0.15 x abilityPower:total magic damage.
//       Cooldown (constant) value: 50
//       FireboltDamage (calculation) flat: 135, ratios: [{"per":"abilityPower:total","coefficient":0.15}]

const model: ItemModel = {
  itemId: 3152,
  name: 'Hextech Rocketbelt',
  reviewedPatch: '16.23.1',
  textHash: '0f9d55ab2caa',
  tunables: {
    dashGold: { label: 'Value of the dash', default: 300, min: 0, max: 1000, step: 50, unit: 'g', help: 'Judgment call. A 275-unit dash once per fight (50 s cooldown); see the rationale on the effect. Worth more to champions who need to reach a target, less to those who stay at range.' },
  },
  referenceUsers: HINT.apBruiser,
  passives: [
    {
      ref: '3152#0', name: 'Supersonic', kind: 'active',
      effects: [
        {
          id: 'missiles', label: 'Supersonic: 135 (+15% AP) magic damage in an arc', grade: 'B', type: 'damage', damageType: 'magic', aoe: true,
          amount: { base: 135, ratios: [{ stat: 'ap', coeff: 0.15 }] },
          trigger: { kind: 'periodic', cooldown: 50 },
          notes: 'Each enemy is damaged once per cast; once per fight (50 s cooldown). Ability power in the ratio includes the item\'s own 60.',
          sourceKeys: ['FireboltDamage', 'Cooldown'],
        },
        {
          id: 'dash', label: 'Supersonic: dash in the target direction', grade: 'C', type: 'utility', kind: 'mobility', estimateGold: { $t: 'dashGold' },
          rationale: 'The dash covers 275 units (wiki; the tooltip gives no distance) once per fight. Spread over a 10 s fight that is 27.5 units per second, which as flat move speed would cost 27.5 × 12 g = 330 g. It is instant and aimed, which is worth more than the same distance walked, but it exists only in fights and not through terrain, which is worth less than permanent move speed; the two are taken to cancel, rounded to 300 g.',
          sourceKeys: ['Cooldown'],
        },
      ],
    },
  ],
  modelNotes: 'The bin holds two cooldowns: 50 s in the tooltip and on the wiki, 40 s on the active spell record. 50 s is used; in the default scenario both mean once per fight.',
};

export default model;
