import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Profane Hydra (6698) - legendary, 2850 g
// Stats: attackDamage 55, abilityHaste 10, lethality 18
// Item limit groups: CleaveItems (with Stridebreaker, Tiamat, Ravenous Hydra, Titanic Hydra); {3541a6d4} (with Ravenous Hydra, Titanic Hydra)
//
// Passive texts and bin values (data/research/sr-items.json):
//   6698#0 Cleave: Attacks deal 0.4 x attackDamage:total (melee) / 0.2 x attackDamage:total (ranged) physical damage to nearby enemies.
//       CleaveDamage (calculation) flat: 0, ratios: [{"per":"attackDamage:total","coefficient":0.4}], ranged{flat: 0, ratios: [{"per":"attackDamage:total","coefficient":0.2}]}
//   6698#1 [active] Heretical Cleave (cooldown 10 s): Deal 0.8 x attackDamage:total physical damage around you.
//       Cooldown (constant) value: 10
//       SlashDamageBase (calculation) flat: 0, ratios: [{"per":"attackDamage:total","coefficient":0.8}]
//   hidden values: {"LethalityAmount":18,"CleaveRadius":350,"ActiveRadius":450,"HealthThreshold":0.5,"MaxProcPerAuto":10}

const model: ItemModel = {
  itemId: 6698,
  name: 'Profane Hydra',
  reviewedPatch: '16.23.1',
  textHash: '53b9f56d7b09',
  referenceUsers: HINT.adAssassin,
  passives: [
    {
      ref: '6698#0', name: 'Cleave', kind: 'passive', uniqueGroup: 'Cleave',
      effects: [
        {
          id: 'cleave', label: 'Attacks deal 40% (melee) / 20% (ranged) AD to other nearby enemies', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'ad', coeff: 0.4, rangedCoeff: 0.2 }] },
          // Cleave never hits the attacked target itself: `secondaryTargetsOnly` counts scenario.targetsHit − 1 other enemies per attack.
          trigger: { kind: 'onHit' }, secondaryTargetsOnly: true,
          notes: 'Cleave only damages enemies around your target, not the target: it is counted on the scenario\'s enemies in an area minus the one you attack (1.5 − 1 = 0.5 by default). In a duel it does nothing; in a clumped team fight it hits two or more.',
          sourceKeys: ['CleaveDamage', 'CleaveRadius'],
        },
      ],
    },
    {
      ref: '6698#1', name: 'Heretical Cleave', kind: 'active',
      effects: [
        {
          id: 'heretical-cleave', label: 'Active: 80% AD physical damage around you (10 s cooldown)', grade: 'B', type: 'damage', damageType: 'physical', aoe: true,
          amount: { ratios: [{ stat: 'ad', coeff: 0.8 }] },
          trigger: { kind: 'periodic', cooldown: 10 },
          notes: 'One use per 10 s fight, hitting the scenario\'s enemies per area effect. The game files still carry a 50% health threshold from an older version of the active; the current text has no such condition, so none is modelled.',
          sourceKeys: ['SlashDamageBase', 'Cooldown', 'ActiveRadius'],
        },
      ],
    },
  ],
  modelNotes: 'Wave clear is outside the champion-fight model. Cleave cannot be owned together with Tiamat, Ravenous Hydra, Titanic Hydra or Stridebreaker (item limit group).',
};

export default model;
