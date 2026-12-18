import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Stormsurge (4646) - legendary, 2800 g
// Stats: abilityPower 90, moveSpeedPercent 6, magicPenFlat 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   4646#0 Stormraider (cooldown 30 s): Dealing 25% of a champion's maximum Health within 2.5s applies Squall to them.
//       Cooldown (constant) value: 30
//       DamageThreshold (constant) value: 25, raw: 0.25, displayMultiplier: 100
//       WindowDuration (constant) value: 2.5
//   4646#1 Squall: After 2 seconds, deal 125 + 0.1 x abilityPower:total magic damage. If the target dies before Squall triggers, it damages nearby enemies.
//       DelayDuration (constant) value: 2
//       SquallDamage (calculation) flat: 125, ratios: [{"per":"abilityPower:total","coefficient":0.1}]
//   hidden values: {"GoldReward":0,"ProcMoveSpeedDuration":1.5,"ProcMoveSpeedAmount":0,"RangedProcDamageMod":1}

const model: ItemModel = {
  itemId: 4646,
  name: 'Stormsurge',
  reviewedPatch: '16.23.1',
  textHash: 'a890ab039f89',
  tunables: {
    squallsPerFight: { label: 'Squalls per fight', default: 0.75, min: 0, max: 1, step: 0.05, unit: 'per fight', help: 'How often you deal 25% of a champion\'s maximum health within 2.5 s (30 s cooldown, so at most once per fight). Burst mages against squishy targets: close to 1. Against tanks, or with sustained damage: much lower.' },
  },
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '4646#0', name: 'Stormraider', kind: 'passive',
      effects: [
        {
          id: 'trigger', label: 'Burst of 25% maximum health within 2.5 s applies Squall', grade: 'B', type: 'ignored',
          reason: 'Counted inside Squall: this is its trigger condition. How often you meet it is the tunable "Squalls per fight" on the damage effect.',
        },
      ],
    },
    {
      ref: '4646#1', name: 'Squall', kind: 'passive',
      effects: [
        {
          id: 'squall', label: 'Squall: 125 (+10% AP) magic damage after 2 s', grade: 'B', type: 'damage', damageType: 'magic',
          amount: { base: 125, ratios: [{ stat: 'ap', coeff: 0.1 }] },
          trigger: { kind: 'oncePerFight', times: { $t: 'squallsPerFight' } },
          notes: 'The model cannot test the burst condition against the scenario target (it has no notion of damage within a 2.5 s window), so the proc rate does not move by itself when you switch to a tank or squishy preset: set the tunable.',
          sourceKeys: ['SquallDamage', 'DelayDuration', 'Cooldown', 'DamageThreshold', 'WindowDuration'],
        },
        {
          id: 'spread', label: 'If the target dies first, the damage hits nearby enemies instead', grade: 'B', type: 'ignored',
          reason: 'Counted inside the Squall proc: the same damage is dealt either to the target or, if it died, to enemies within 600 units of it. It is valued as one hit either way; the cases where it spreads to several enemies are not added.',
        },
      ],
    },
  ],
};

export default model;
