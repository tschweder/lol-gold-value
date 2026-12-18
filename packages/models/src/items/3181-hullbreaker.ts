import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Hullbreaker (3181) - legendary, 3000 g
// Stats: health 500, attackDamage 40, moveSpeedPercent 4
//
// Passive texts and bin values (data/research/sr-items.json):
//   3181#0 Skipper: Every fifth Attack against champions and epic monsters deals 1.2 x attackDamage:base + 0.05 x maxHealth:total (melee) / 0.84 x attackDamage:base + 0.035 x maxHealth:total (ranged) bonus physical damage, increased to 3 x attackDamage:base + 0.1 x maxHealth:total (melee) / 2.1 x attackDamage:base + 0.07 x maxHealth:total (ranged) against structures.
//       MaxStackDamage (calculation) flat: 0, ratios: [{"per":"attackDamage:base","coefficient":1.2},{"per":"maxHealth:total","coefficient":0.05}], ranged{flat: 0, ratios: [{"per":"attackDamage:base","coefficient":0.84},{"per":"maxHealth:total","coefficient":0.035}]}
//       MaxStackDamageVSStructures (calculation) flat: 0, ratios: [{"per":"attackDamage:base","coefficient":3},{"per":"maxHealth:total","coefficient":0.1}], ranged{flat: 0, ratios: [{"per":"attackDamage:base","coefficient":2.1},{"per":"maxHealth:total","coefficient":0.07}]}
//   3181#1 Boarding Party: Nearby allied siege and super minions gain 70-130 (lvl 1-18) (melee) / 35-65 (lvl 1-18) (ranged) Armor and Magic Resist.
//       BonusMinionResists (calculation) flat: byLevel[70,70,70,70,70,70,70,70,76,82,88,94,100,106,112,118,124,130], ranged{flat: byLevel[35,35,35,35,35,35,35,35,38,41,44,47,50,53,56,59,62,65]}
//   hidden values: {"SkipperStackDuration":10,"RangedSkipperADRatio":0.7,"RangedSkipperADRatioVSStructures":2}

const model: ItemModel = {
  itemId: 3181,
  name: 'Hullbreaker',
  reviewedPatch: '16.23.1',
  textHash: 'ae12bb7d78e7',
  referenceUsers: HINT.fighterMelee,
  passives: [
    {
      ref: '3181#0', name: 'Skipper', kind: 'passive',
      effects: [
        {
          id: 'skipper', label: 'Every fifth attack: 120% base AD + 5% max health (melee) / 84% + 3.5% (ranged)', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'baseAd', coeff: 1.2, rangedCoeff: 0.84 }, { stat: 'maxHealth', coeff: 0.05, rangedCoeff: 0.035 }] },
          trigger: { kind: 'onHit', everyN: 5 },
          notes: 'Max health is your own, including the item\'s 500. Stacks last 10 s, so they usually carry over from the minion wave into a fight; the model counts attacks made in the fight only. The wiki describes the proc as the attack after four or five stacks; the tooltip\'s "every fifth attack" is used.',
          sourceKeys: ['MaxStackDamage', 'SkipperStackDuration'],
        },
        {
          id: 'structures', label: 'Increased Skipper damage against structures', grade: 'C', type: 'ignored',
          reason: 'Structure-only: 300% base AD + 10% max health against towers has no value in a champion fight.',
        },
      ],
    },
    {
      ref: '3181#1', name: 'Boarding Party', kind: 'passive',
      effects: [
        { id: 'minions', label: 'Armor and magic resist for nearby siege and super minions', grade: 'C', type: 'ignored', reason: 'Minion-only: no value in a champion fight.' },
      ],
    },
  ],
  modelNotes: 'Hullbreaker is a split-push item. Tower damage and stronger siege minions, which are most of what its price buys, are outside the champion-fight model, so the item will look weak here.',
};

export default model;
