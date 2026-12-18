import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Bandlepipes (2524) - legendary, 2300 g
// Stats: health 200, armor 20, magicResist 20, abilityHaste 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   2524#0 Fanfare: Slowing or Immobilizing an enemy champion grants Fanfare for 8 (melee) / 4 (ranged) seconds. Fanfare grants you 20 Move Speed. While you have Fanfare, nearby allies, including yourself, gain 30% (melee) / 20.01% (ranged) Attack Speed.
//       BuffDuration (calculation) flat: 8, ranged{flat: 4}
//       MoveSpeed (constant) value: 20
//       AuraAttackSpeed (calculation) flat: 30, unit: "percent", ranged{flat: 20.01, unit: "percent"}
//   hidden values: {"Cooldown":0,"EnemyDetectRange":400,"AuraRange":900,"ASDuration":1}

const model: ItemModel = {
  itemId: 2524,
  name: 'Bandlepipes',
  reviewedPatch: '16.23.1',
  textHash: 'c8e3f5ddfbc0',
  tunables: {
    fanfareUptime: { label: 'Fanfare uptime', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Fanfare starts when you first slow or immobilise an enemy champion and lasts 8 s (melee) or 4 s (ranged); each new one refreshes it. Melee with reliable crowd control: 0.6 to 0.8. Ranged: about 0.4. No slow or immobilise in your kit: 0.' },
  },
  referenceUsers: HINT.support,
  passives: [
    {
      ref: '2524#0', name: 'Fanfare', kind: 'passive',
      effects: [
        {
          id: 'move-speed', label: '20 move speed during Fanfare', grade: 'B', type: 'stat',
          stats: { moveSpeedFlat: 20 }, uptime: { $t: 'fanfareUptime' },
          sourceKeys: ['MoveSpeed', 'BuffDuration'],
          combatOnly: true,
        },
        {
          id: 'attack-speed-aura', label: '30% / 20% attack speed for you and nearby allies', grade: 'B', type: 'stat', beneficiary: 'team',
          stats: { attackSpeedPercent: { base: 30, ranged: 20.01 } }, uptime: { $t: 'fanfareUptime' },
          notes: 'Your own share is priced with your attack-speed fit. Each ally within 900 units is priced at the plain attack-speed price, whether or not they use attack speed; the number of allies is the scenario\'s "allies affected". The bin value for ranged holders is 20.01, shown as 20% in game.',
          sourceKeys: ['AuraAttackSpeed', 'BuffDuration', 'AuraRange'],
        },
      ],
    },
  ],
  modelNotes: 'The trigger (landing a slow or an immobilise) is not derived from the champion kit, which carries no crowd-control flags: the uptime tunable carries it. One uptime is used for melee and ranged holders although the buff lasts 8 s and 4 s.',
};

export default model;
