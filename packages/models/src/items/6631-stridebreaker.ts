import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Stridebreaker (6631) - legendary, 3300 g
// Stats: health 450, attackDamage 40, attackSpeedPercent 25
// Item limit groups: CleaveItems (with Profane Hydra, Tiamat, Ravenous Hydra, Titanic Hydra)
//
// Passive texts and bin values (data/research/sr-items.json):
//   6631#0 Cleave: Attacks deal 0.4 x attackDamage:total (melee) / 0.2 x attackDamage:total (ranged) physical damage to nearby enemies.
//       MeleeItemCalcValue (calculation) flat: 0, ratios: [{"per":"attackDamage:total","coefficient":0.4}]
//       RangedItemCalcValue (calculation) flat: 0, ratios: [{"per":"attackDamage:total","coefficient":0.2}]
//   6631#1 [active] Breaking Shockwave (cooldown 15 s): Deal 0.8 x attackDamage:total physical damage and Slow nearby enemies by 35%. / Gain 35% decaying Move Speed per champion hit for 3 seconds.
//       Cooldown (constant) value: 15
//       SlashDamage (calculation) flat: 0, ratios: [{"per":"attackDamage:total","coefficient":0.8}]
//       MSSlow (constant) value: 35, raw: -0.35, displayMultiplier: -100
//       ActiveMS (constant) value: 35, raw: 0.35, displayMultiplier: 100
//       Duration (constant) value: 3
//   hidden values: {"Haste":0,"FlatMS":0,"CleaveRadius":450,"PassiveRadius":350,"MoveSpeedMod":0,"MoveSpeedDuration":2,"DecayRate":0.8,"MaxProcPerAuto":10}

const model: ItemModel = {
  itemId: 6631,
  name: 'Stridebreaker',
  reviewedPatch: '16.23.1',
  textHash: '53353df378a4',
  tunables: {
    shockwaveSlowGold: { label: 'Value of the Breaking Shockwave slow', default: 250, min: 0, max: 800, step: 25, unit: 'g', help: 'Judgment call. A 35% slow for 3 s on the enemies around you, once per fight; see the rationale on the effect.' },
    shockwaveSpeedUptime: { label: 'Breaking Shockwave move speed, as uptime of the full 35%', default: 0.2, min: 0, max: 0.6, step: 0.05, unit: 'share of fight', help: '35% move speed per champion hit, decaying to nothing over 3 s: on average half of it for 3 s of a 10 s fight, 0.15 per champion hit. 0.2 is between one and two champions hit.' },
  },
  referenceUsers: HINT.fighterMelee,
  passives: [
    {
      ref: '6631#0', name: 'Cleave', kind: 'passive', uniqueGroup: 'Cleave',
      effects: [
        {
          id: 'cleave', label: 'Attacks deal 40% (melee) / 20% (ranged) AD to other nearby enemies', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'ad', coeff: 0.4, rangedCoeff: 0.2 }] },
          // Cleave never hits the attacked target itself: `secondaryTargetsOnly` counts scenario.targetsHit − 1 other enemies per attack.
          trigger: { kind: 'onHit' }, secondaryTargetsOnly: true,
          notes: 'Cleave only damages enemies around your target, not the target: it is counted on the scenario\'s enemies in an area minus the one you attack (1.5 − 1 = 0.5 by default). In a duel it does nothing; in a clumped team fight it hits two or more.',
          sourceKeys: ['MeleeItemCalcValue', 'RangedItemCalcValue', 'PassiveRadius'],
        },
      ],
    },
    {
      ref: '6631#1', name: 'Breaking Shockwave', kind: 'active',
      effects: [
        {
          id: 'shockwave', label: 'Active: 80% AD physical damage around you (15 s cooldown)', grade: 'B', type: 'damage', damageType: 'physical', aoe: true,
          amount: { ratios: [{ stat: 'ad', coeff: 0.8 }] },
          trigger: { kind: 'periodic', cooldown: 15 },
          notes: 'One use per 10 s fight, hitting the scenario\'s enemies per area effect.',
          sourceKeys: ['SlashDamage', 'Cooldown', 'CleaveRadius'],
        },
        {
          id: 'shockwave-slow', label: 'Active: slows nearby enemies by 35% for 3 s', grade: 'C', type: 'utility', kind: 'slow', estimateGold: { $t: 'shockwaveSlowGold' },
          rationale: 'A 35% slow on an enemy moving at about 390 is a 135 move speed swing in your favour; bought as flat move speed (12 g per point) that is about 1600 g if it were permanent. It lasts 3 s of a 10 s fight (× 0.3), once per fight (15 s cooldown), and half of what move speed is bought for is crossing the map, which a slow does not give (× 0.5): about 250 g. That it slows everyone within 450 units is taken to offset the fights where you cannot get into range to use it.',
          notes: 'The game constants give a 35% slow and a 3 s duration; the tooltip text does not state the slow\'s duration, the wiki does (3 s).',
          sourceKeys: ['MSSlow', 'Duration', 'Cooldown'],
        },
        {
          id: 'shockwave-speed', label: 'Active: 35% decaying move speed per champion hit for 3 s', grade: 'B', type: 'stat',
          stats: { moveSpeedPercent: 35 }, uptime: { $t: 'shockwaveSpeedUptime' },
          notes: 'The decay and the number of champions hit are folded into the uptime tunable. In-combat move speed convention: the permanent move speed price x the share of the fight it is active x 0.5 (a burst inside a fight gives no map movement; the same factor as the slow yardstick).',
          sourceKeys: ['ActiveMS', 'Duration'],
          combatOnly: true,
        },
      ],
    },
  ],
  modelNotes: 'Cleave cannot be owned together with Tiamat, Ravenous Hydra, Titanic Hydra or Profane Hydra (item limit group). Wave clear is outside the champion-fight model.',
};

export default model;
