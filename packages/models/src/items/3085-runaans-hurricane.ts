import type { ItemModel } from '../types.ts';

// Runaan's Hurricane (3085) - legendary, 2650 g
// Stats: attackSpeedPercent 40, critChancePercent 25, moveSpeedPercent 5
//
// Passive texts and bin values (data/research/sr-items.json):
//   3085#0 Wind's Fury: Attacks fire bolts at 2 additional enemies near the target. / Each bolt deals 0.6 x attackDamage:total physical damage and applies On-Hit effects.
//       Effect3Amount (constant) value: 2
//       BoltDamage (calculation) flat: 0, ratios: [{"per":"attackDamage:total","coefficient":0.6}]
//   hidden values: {"BoltMinPercent":40,"BoltMaxPercent":40,"ExtraRangeOnBoltCheck":65,"OnHitDamage":0}

const model: ItemModel = {
  itemId: 3085,
  name: "Runaan's Hurricane",
  reviewedPatch: '16.23.1',
  textHash: '2f454bd8b776',
  passives: [
    {
      ref: '3085#0', name: "Wind's Fury", kind: 'passive',
      effects: [
        {
          id: 'bolts', label: 'Bolts at up to 2 other enemies: 60% AD each, can crit', grade: 'B', type: 'damage', damageType: 'physical', canCrit: true,
          // Ranged only ("Must be Ranged"): the melee coefficient is 0.
          amount: { ratios: [{ stat: 'ad', coeff: 0, rangedCoeff: 0.6 }] },
          // Bolts never hit the attacked target: `secondaryTargetsOnly` counts scenario.targetsHit − 1 other enemies, at most 2 bolts.
          trigger: { kind: 'onHit' }, secondaryTargetsOnly: true, maxTargets: 2,
          notes: 'Bolts only go to enemies other than your target: counted on the scenario\'s enemies in an area minus the one you attack (1.5 − 1 = 0.5 by default), at most 2. In a duel it does nothing; with two more enemies in range every attack fires two bolts. The game files also carry bolt percentages of 40 that the tooltip does not use; the tooltip\'s calculation (60% AD) is used. Melee champions cannot buy the item.',
          sourceKeys: ['BoltDamage', 'Effect3Amount'],
        },
        {
          id: 'bolt-on-hit', label: 'Bolts apply on-hit effects', grade: 'B', type: 'ignored',
          reason: 'Not valued here: the item has no on-hit effect of its own, and the model does not let one item\'s passive multiply another\'s. In a build with on-hit items (Kraken Slayer, Blade of the Ruined King, Wit\'s End) the bolts are worth more than shown.',
        },
      ],
    },
  ],
  modelNotes: 'Wave clear is outside the champion-fight model.',
};

export default model;
