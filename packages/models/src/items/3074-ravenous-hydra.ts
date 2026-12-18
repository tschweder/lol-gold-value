import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Ravenous Hydra (3074) - legendary, 3300 g
// Stats: attackDamage 65, abilityHaste 15, lifeStealPercent 12
// Item limit groups: CleaveItems (with Profane Hydra, Stridebreaker, Tiamat, Titanic Hydra); {3541a6d4} (with Profane Hydra, Titanic Hydra)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3074#0 Cleave: Attacks deal 0.4 x attackDamage:total (melee) / 0.2 x attackDamage:total (ranged) physical damage to nearby enemies.
//       MeleeItemCalcValue (calculation) flat: 0, ratios: [{"per":"attackDamage:total","coefficient":0.4}]
//       RangedItemCalcValue (calculation) flat: 0, ratios: [{"per":"attackDamage:total","coefficient":0.2}]
//   3074#1 [active] Ravenous Crescent (cooldown 10 s): Deal 0.8 x attackDamage:total physical damage to enemies around you. / Your Life Steal applies to this damage.
//       Cooldown (constant) value: 10
//       PrimaryDamage (calculation) flat: 0, ratios: [{"per":"attackDamage:total","coefficient":0.8}]
//   hidden values: {"CleaveRadius":350,"Radius":450,"VampAmp":1,"MaxProcPerAuto":10}

const model: ItemModel = {
  itemId: 3074,
  name: 'Ravenous Hydra',
  reviewedPatch: '16.23.1',
  textHash: '1f146aadf68a',
  referenceUsers: HINT.fighterMelee,
  passives: [
    {
      ref: '3074#0', name: 'Cleave', kind: 'passive', uniqueGroup: 'Cleave',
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
      ref: '3074#1', name: 'Ravenous Crescent', kind: 'active',
      effects: [
        {
          id: 'crescent', label: 'Active: 80% AD physical damage around you (10 s cooldown)', grade: 'B', type: 'damage', damageType: 'physical', aoe: true,
          amount: { ratios: [{ stat: 'ad', coeff: 0.8 }] },
          trigger: { kind: 'periodic', cooldown: 10 },
          notes: 'One use per 10 s fight, hitting the scenario\'s enemies per area effect.',
          sourceKeys: ['PrimaryDamage', 'Cooldown', 'Radius'],
        },
        {
          id: 'crescent-life-steal', label: 'Life steal applies to Cleave and Crescent damage', grade: 'B', type: 'ignored',
          reason: 'Not valued: against champions it is small (the item\'s 12% life steal on roughly 300 post-armor damage from Cleave and Crescent is about 35 health per fight), and the schema has no heal that scales with another effect\'s damage. Its real worth is sustain while clearing minion waves, which is outside the fight model.',
        },
      ],
    },
  ],
  modelNotes: 'Wave clear and sustain on minions, the main reasons to buy this item, are outside the champion-fight model. Cleave cannot be owned together with Tiamat, Titanic Hydra, Profane Hydra or Stridebreaker (item limit group).',
};

export default model;
