import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Unending Despair (2502) - legendary, 2800 g
// Stats: health 400, armor 50, abilityHaste 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   2502#0 Anguish: Every 4 seconds while in combat with champions, deal 0.03 x maxHealth:bonus magic damage to nearby enemy champions and heal for 250% of the damage dealt.
//       Cooldown (constant) value: 4
//       DrainCalc (calculation) flat: 0, ratios: [{"per":"maxHealth:bonus","coefficient":0.03}]
//       HealMultiplier (constant) value: 250, raw: 2.5, displayMultiplier: 100
//   hidden values: {"DrainRange":650}

const model: ItemModel = {
  itemId: 2502,
  name: 'Unending Despair',
  reviewedPatch: '16.23.1',
  textHash: '73af953ee2e5',
  tunables: {
    drainHealShare: { label: 'Drain heal: enemies hit × damage that gets through', default: 0.9, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The heal is 250% of the damage actually dealt. 1.5 enemies drained × 0.6 that gets through 68 magic resist = 0.9. One enemy with 100 magic resist is 0.5. The model cannot go above 1.' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '2502#0', name: 'Anguish', kind: 'passive',
      effects: [
        {
          id: 'drain-damage', label: 'Every 4 s: 3% of bonus health as magic damage to nearby champions', grade: 'B', type: 'damage', damageType: 'magic', aoe: true,
          amount: { ratios: [{ stat: 'bonusHealth', coeff: 0.03 }] },
          trigger: { kind: 'periodic', cooldown: 4 },
          notes: 'Counted as 2.5 pulses in a 10 s fight (the engine counts cooldowns continuously; strictly it is 2, at 4 s and 8 s). Assumes the enemies are within 650 units.',
          sourceKeys: ['DrainCalc', 'Cooldown', 'DrainRange'],
        },
        {
          id: 'drain-heal', label: 'Heal for 250% of the damage dealt', grade: 'B', type: 'heal',
          // 2.5 (HealMultiplier) × 3% of bonus health per enemy drained, before the enemy's magic resist
          amount: { ratios: [{ stat: 'bonusHealth', coeff: 0.075 }] },
          trigger: { kind: 'periodic', cooldown: 4 },
          effectiveness: { $t: 'drainHealShare' },
          notes: 'The schema cannot tie a heal to the post-mitigation damage of another effect, so the number of enemies drained and their magic resist are folded into one tunable share.',
          sourceKeys: ['HealMultiplier', 'DrainCalc', 'Cooldown'],
        },
      ],
    },
  ],
  modelNotes: 'The heal does not follow the scenario target automatically (the enemy magic resist and the number of enemies are inside the drainHealShare tunable): lower it against tankier targets.',
};

export default model;
