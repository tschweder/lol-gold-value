import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Zeke's Convergence (3050) - legendary, 2200 g
// Stats: health 300, armor 25, magicResist 25, abilityHaste 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   3050#0 Cryocombustion: Gain 15 Ultimate Ability Haste.
//       UltimateHaste (constant) value: 15
//   3050#1 Frostfire Tempest (cooldown 45 s): Casting your Ultimate readies a storm for 5 seconds. / When you get near an enemy champion, summon the storm around you for 5 seconds, dealing 30 magic damage per second and Slowing enemies affected by 30%.
//       Cooldown (constant) value: 45
//       ReadyDuration (constant) value: 5
//       Duration (constant) value: 5
//       DamagePerSecond (constant) value: 30
//       SlowAmount (constant) value: 30, raw: 0.3, displayMultiplier: 100
//   hidden values: {"StormRadius":350}

const model: ItemModel = {
  itemId: 3050,
  name: "Zeke's Convergence",
  reviewedPatch: '16.23.1',
  textHash: '1f435afdbaea',
  tunables: {
    stormSlowGold: { label: 'Value of the storm\'s 30% slow', default: 175, min: 0, max: 800, step: 25, unit: 'g', help: 'Judgment call: a 30% slow for half of a fight, in the fights where the ultimate is ready (about half of them); see the rationale on the effect.' },
  },
  referenceUsers: HINT.support,
  passives: [
    {
      ref: '3050#0', name: 'Cryocombustion', kind: 'passive',
      effects: [
        { id: 'ult-haste', label: '15 ultimate haste', grade: 'A', type: 'stat', stats: { ultimateHaste: 15 }, uptime: 1, sourceKeys: ['UltimateHaste'] },
      ],
    },
    {
      ref: '3050#1', name: 'Frostfire Tempest', kind: 'passive',
      effects: [
        {
          id: 'storm-damage', label: 'Storm after the ultimate: 30 magic damage per second for 5 s', grade: 'B', type: 'damage', damageType: 'magic', aoe: true,
          // 30 per second × 5 s -> total over the duration
          amount: { base: 150 }, duration: 5,
          trigger: { kind: 'onUltimate', cooldown: 45 },
          notes: 'Assumes the enemies stay inside the 350 radius for the full 5 s (the storm follows you). Triggers on the cast of any ultimate, damaging or not, when the ultimate is up; the 45 s cooldown limits ultimates with very short cooldowns.',
          sourceKeys: ['DamagePerSecond', 'Duration', 'ReadyDuration', 'Cooldown', 'StormRadius'],
        },
        {
          id: 'storm-slow', label: 'Storm slows by 30%', grade: 'C', type: 'utility', kind: 'slow', estimateGold: { $t: 'stormSlowGold' },
          rationale: 'A 30% slow on an enemy moving at about 390 is a 117 move speed swing in your favour; bought as flat move speed (12 g per point) that is about 1400 g if it were permanent. The storm lasts 5 s of a 10 s fight (x 0.5), only in fights where the ultimate is ready (about half of them for a 90 s ultimate: x 0.5), and half of what move speed is bought for is crossing the map, which a slow does not give (x 0.5): about 175 g. That it can slow several enemies is taken to offset enemies walking out of the 350 radius.',
          sourceKeys: ['SlowAmount', 'Duration', 'StormRadius'],
        },
      ],
    },
  ],
  modelNotes: 'The storm also damages monsters (not valued). The 5 s "ready" window before the storm starts is not modelled.',
};

export default model;
