import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Serpent's Fang (6695) - legendary, 2500 g
// Stats: attackDamage 55, lethality 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   6695#0 Shield Reaver: Damaging an enemy champion reduces Shields they gain by 50 (melee) / 35 (ranged)% for 3 seconds. / If they were not already affected by Shield Reaver, reduce Shields on them by 50 (melee) / 35 (ranged)%.
//       ShieldShredMeleeRangedSplit (meleeRangedSplit) melee: [{"key":"ShieldShred","kind":"constant","value":50}], ranged{0: {"key":"ShieldShredRange","kind":"constant","value":35}}
//       DebuffDuration (constant) value: 3
//       ShieldWoundMeleeRangedSplit (meleeRangedSplit) melee: [{"key":"ShieldWounds","kind":"constant","value":50}], ranged{0: {"key":"ShieldWoundsRange","kind":"constant","value":35}}
//   hidden values: {"LethalityAmount":15}

const model: ItemModel = {
  itemId: 6695,
  name: "Serpent's Fang",
  reviewedPatch: '16.23.1',
  textHash: '8894886b475a',
  tunables: {
    shieldReaverMelee: { label: 'Value of Shield Reaver (melee, 50%)', default: 300, min: 0, max: 1500, step: 25, unit: 'g', help: 'Judgment call. Worth nothing against a team without shields and a lot against enchanters and shield items; see the rationale on the effect.' },
    shieldReaverRanged: { label: 'Value of Shield Reaver (ranged, 35%)', default: 210, min: 0, max: 1050, step: 15, unit: 'g', help: 'Judgment call. The melee estimate × 35 ÷ 50, because ranged champions reduce shields by 35% instead of 50%.' },
  },
  referenceUsers: HINT.adAssassin,
  passives: [
    {
      ref: '6695#0', name: 'Shield Reaver', kind: 'passive',
      effects: [
        {
          id: 'shield-reaver-melee', label: 'Shields on enemies you damage are reduced by 50% (melee)', grade: 'C', type: 'utility', kind: 'antiShield', appliesTo: 'melee', estimateGold: { $t: 'shieldReaverMelee' },
          rationale: 'Outcome-based: no other item sells this effect. A target with a shield (an enchanter\'s, a Lifeline item, a kit shield) gains about 300 health of shields in a mid-game fight; cutting that in half is 150 extra damage, 8% of a typical champion\'s 1850 damage per fight, or about 590 g at 73 g per 1% of offense. Counted at half, 300 g, because about every second target has no shield worth mentioning. Enemy shields are not in the fight model, so this is an average over opponents: nothing against a team without shields, well over 1000 g against Karma, Lulu or a team full of Lifeline items.',
          sourceKeys: ['ShieldShred', 'ShieldWounds', 'DebuffDuration'],
        },
        {
          id: 'shield-reaver-ranged', label: 'Shields on enemies you damage are reduced by 35% (ranged)', grade: 'C', type: 'utility', kind: 'antiShield', appliesTo: 'ranged', estimateGold: { $t: 'shieldReaverRanged' },
          rationale: 'The melee estimate scaled to the ranged value of the passive: 300 g × 35% ÷ 50% = 210 g. See the melee line for where the 300 g comes from (half of the 590 g that halving a 300-health shield is worth as extra damage).',
          sourceKeys: ['ShieldShredRange', 'ShieldWoundsRange', 'DebuffDuration'],
        },
      ],
    },
  ],
  modelNotes: 'Both sentences of the passive (shields gained while affected are reduced; shields already on the target are reduced when it is applied) are one estimate. The model has no enemy shields, so the value does not react to the scenario.',
};

export default model;
