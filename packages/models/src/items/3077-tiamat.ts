import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Tiamat (3077) - epic, 1200 g
// Stats: attackDamage 25
// Item limit groups: CleaveItems (with Profane Hydra, Stridebreaker, Ravenous Hydra, Titanic Hydra)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3077#0 Cleave: Attacks deal 0.4 x attackDamage:total (melee) / 0.2 x attackDamage:total (ranged) physical damage to nearby enemies.
//       MeleeItemCalcValue (calculation) flat: 0, ratios: [{"per":"attackDamage:total","coefficient":0.4}]
//       RangedItemCalcValue (calculation) flat: 0, ratios: [{"per":"attackDamage:total","coefficient":0.2}]
//   3077#1 [active] Crescent (cooldown 10 s): Deal 0.75 x attackDamage:total physical damage to enemies around you.
//       Cooldown (constant) value: 10
//       PrimaryDamage (calculation) flat: 0, ratios: [{"per":"attackDamage:total","coefficient":0.75}]
//   hidden values: {"CleaveRadius":350,"Radius":450,"MaxProcPerAuto":10}

const model: ItemModel = {
  itemId: 3077,
  name: 'Tiamat',
  reviewedPatch: '16.23.1',
  textHash: 'cd7511e4e8b7',
  referenceUsers: HINT.fighterMelee,
  passives: [
    {
      ref: '3077#0', name: 'Cleave', kind: 'passive', uniqueGroup: 'Cleave',
      effects: [
        {
          id: 'cleave', label: 'Attacks deal 40% (melee) / 20% (ranged) AD to other nearby enemies', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'ad', coeff: 0.4, rangedCoeff: 0.2 }] },
          // Cleave never hits the attacked target itself: `secondaryTargetsOnly` counts scenario.targetsHit − 1 other enemies per attack.
          trigger: { kind: 'onHit' }, secondaryTargetsOnly: true,
          notes: 'Cleave only damages enemies around your target, not the target: it is counted on the scenario\'s enemies in an area minus the one you attack (1.5 − 1 = 0.5 by default). In a duel it does nothing; in a clumped team fight it hits two or more.',
          sourceKeys: ['MeleeItemCalcValue', 'RangedItemCalcValue', 'CleaveRadius'],
        },
      ],
    },
    {
      ref: '3077#1', name: 'Crescent', kind: 'active',
      effects: [
        {
          id: 'crescent', label: 'Active: 75% AD physical damage around you (10 s cooldown)', grade: 'B', type: 'damage', damageType: 'physical', aoe: true,
          amount: { ratios: [{ stat: 'ad', coeff: 0.75 }] },
          trigger: { kind: 'periodic', cooldown: 10 },
          notes: 'One use per 10 s fight, hitting the scenario\'s enemies per area effect.',
          sourceKeys: ['PrimaryDamage', 'Cooldown', 'Radius'],
        },
      ],
    },
  ],
  modelNotes: 'Wave clear, the main reason to buy this item, is outside the champion-fight model. Cleave cannot be owned together with Ravenous Hydra, Titanic Hydra, Profane Hydra or Stridebreaker (item limit group).',
};

export default model;
