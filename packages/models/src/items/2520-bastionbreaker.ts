import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Bastionbreaker (2520) - legendary, 3000 g
// Stats: attackDamage 55, abilityHaste 15, lethality 18
//
// Passive texts and bin values (data/research/sr-items.json):
//   2520#0 Shaped Charge (cooldown 20 s): Dealing Ability damage to a Champion or Epic Monster deals an additional 40 + 1.5 x lethality:total (melee) / 20 + 0.75 x lethality:total (ranged) true damage.
//       Cooldown (constant) value: 20
//       AbilityDamageCalc (calculation) flat: 40, ratios: [{"per":"lethality:total","coefficient":1.5}], ranged{flat: 20, ratios: [{"per":"lethality:total","coefficient":0.75}]}
//   2520#1 Sabotage: Taking down a champion within 3 seconds of damaging them grants Sabotage for 25000 seconds. While you have Sabotage, your next Attack against an Epic Monster or Turret deals an additional 300 + 25 x lethality:total (melee) / 240 + 20 x lethality:total (ranged) true damage over 3 seconds.
//       TakedownWindow (constant) value: 3
//       BuffDuration (constant) value: 25000
//       DamageCalc (calculation) flat: 300, ratios: [{"per":"lethality:total","coefficient":25}], ranged{flat: 240, ratios: [{"per":"lethality:total","coefficient":20}]}
//       DoTDuration (constant) value: 3
//   hidden values: {"LethalityAmount":18}

const model: ItemModel = {
  itemId: 2520,
  name: 'Bastionbreaker',
  reviewedPatch: '16.23.1',
  textHash: '06f3923e9aad',
  referenceUsers: HINT.adAssassin,
  passives: [
    {
      ref: '2520#0', name: 'Shaped Charge', kind: 'passive',
      effects: [
        {
          id: 'charge', label: 'Ability damage: 40 + 1.5 per lethality (melee) / 20 + 0.75 per lethality (ranged) true damage', grade: 'B', type: 'damage', damageType: 'true',
          amount: { base: 40, ranged: 20, ratios: [{ stat: 'lethality', coeff: 1.5, rangedCoeff: 0.75 }] },
          trigger: { kind: 'onAbilityHit', cooldown: 20 },
          notes: 'Once per fight: the 20 s cooldown is longer than the 10 s fight. Lethality is your total, including the item\'s own 18.',
          sourceKeys: ['AbilityDamageCalc', 'Cooldown'],
        },
      ],
    },
    {
      ref: '2520#1', name: 'Sabotage', kind: 'passive',
      effects: [
        { id: 'sabotage', label: 'After a takedown: bonus true damage to an epic monster or turret', grade: 'C', type: 'ignored', reason: 'Epic monsters and turrets only: no value in a champion fight. (300 + 25 per lethality melee / 240 + 20 per lethality ranged true damage over 3 s on the next attack against one.)' },
      ],
    },
  ],
  modelNotes: 'Sabotage (objective and turret damage after a takedown) is the reason to pick this item over other lethality items and is not valued: the model only knows champion fights.',
};

export default model;
