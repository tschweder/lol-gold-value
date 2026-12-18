import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Shurelya's Battlesong (2065) - legendary, 2200 g
// Stats: abilityPower 50, abilityHaste 15, moveSpeedPercent 4, baseManaRegenPercent 125
//
// Passive texts and bin values (data/research/sr-items.json):
//   2065#0 [active] Inspiring Speech (cooldown 75 s): Grant nearby allies 30% Move Speed for 4 seconds.
//       Cooldown (constant) value: 75
//       ActiveMoveSpeed (constant) value: 30, raw: 0.3, displayMultiplier: 100
//       BuffDuration (constant) value: 4
//   hidden values: {"ActiveCooldown":75,"ItemRange":1000,"PerChampCD":4}

const model: ItemModel = {
  itemId: 2065,
  name: "Shurelya's Battlesong",
  reviewedPatch: '16.23.1',
  textHash: '6adf4fdf9960',
  tunables: {
    speechUptime: { label: "Share of the fight with Inspire's move speed", default: 0.2, min: 0, max: 0.4, step: 0.05, unit: 'share of fight', help: '4 s of a 10 s fight, in the fights where the active is ready: 90 / (90 + 75) = 55% of them with its 75 s cooldown (0.4 x 0.55, rounded). 0.4 if you have it for every fight.' },
  },
  referenceUsers: HINT.support,
  passives: [
    {
      ref: '2065#0', name: 'Inspiring Speech', kind: 'active',
      effects: [
        {
          id: 'speed', label: '30% move speed for you and nearby allies for 4 s', grade: 'B', type: 'stat', beneficiary: 'team',
          stats: { moveSpeedPercent: 30 }, uptime: { $t: 'speechUptime' },
          notes: 'In-combat move speed convention: the permanent move speed price x the share of the fight it is active x 0.5 (a burst inside a fight gives no map movement; the same factor as the slow yardstick). One use per fight (75 s cooldown), 4 s of a 10 s fight, for you and each affected ally. The tooltip only says "nearby allies"; the wiki says it also speeds you up, and the holder is counted.',
          sourceKeys: ['ActiveMoveSpeed', 'BuffDuration', 'Cooldown'],
          combatOnly: true,
        },
      ],
    },
  ],
  modelNotes: 'The whole value is move speed for three champions (you and the scenario\'s two allies) by the in-combat move speed convention: permanent price x share of the fight x 0.5. The engage / disengage value of a team-wide speed-up is not modelled separately, and neither is the 1000 range.',
};

export default model;
