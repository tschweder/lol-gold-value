import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Experimental Hexplate (3073) - legendary, 3000 g
// Stats: health 450, attackDamage 40, attackSpeedPercent 20
//
// Passive texts and bin values (data/research/sr-items.json):
//   3073#0 Hexcharged: Gain 30 Ultimate Ability Haste.
//       UltimateHaste (constant) value: 30
//   3073#1 Overdrive (cooldown 30 s): After casting your Ultimate, gain 50 (melee) / 25 (ranged)% Attack Speed and 20 (melee) / 10 (ranged)% Move Speed for 8 seconds.
//       Cooldown (constant) value: 30
//       BonusAS (meleeRangedSplit) melee: [{"key":"BonusASMelee","kind":"constant","value":50}], ranged{0: {"key":"BonusASRanged","kind":"constant","value":25}}
//       BonusMS (meleeRangedSplit) melee: [{"key":"BonusMSMelee","kind":"constant","value":20}], ranged{0: {"key":"BonusMSRanged","kind":"constant","value":10}}
//       HasteDuration (constant) value: 8
//   hidden values: {"MovementSpeedBonus":0.2}

const model: ItemModel = {
  itemId: 3073,
  name: 'Experimental Hexplate',
  reviewedPatch: '16.23.1',
  textHash: '9d98a1900a57',
  tunables: {
    overdriveUptime: { label: 'Overdrive uptime', default: 0.4, min: 0, max: 0.8, step: 0.05, unit: 'share of fight', help: 'Overdrive lasts 8 s after you cast your ultimate: 0.8 of a fight in which the ultimate is ready. An 80 to 100 s ultimate is ready in about half of the fights (fight interval / (fight interval + cooldown)): 0.8 x 0.5. Raise it for a short-cooldown ultimate.' },
  },
  referenceUsers: HINT.fighter,
  passives: [
    {
      ref: '3073#0', name: 'Hexcharged', kind: 'passive',
      effects: [
        { id: 'ult-haste', label: '30 ultimate haste', grade: 'A', type: 'stat', stats: { ultimateHaste: 30 }, uptime: 1, sourceKeys: ['UltimateHaste'] },
      ],
    },
    {
      ref: '3073#1', name: 'Overdrive', kind: 'passive',
      effects: [
        {
          id: 'overdrive', label: 'After your ultimate: 50% / 25% attack speed and 20% / 10% move speed for 8 s (melee / ranged)', grade: 'B', type: 'stat',
          stats: { attackSpeedPercent: { base: 50, ranged: 25 }, moveSpeedPercent: { base: 20, ranged: 10 } },
          uptime: { $t: 'overdriveUptime' },
          notes: 'The 30 s cooldown starts on the ultimate cast and is over before the next fight, so it never limits the uptime. The attack speed is priced in full for its uptime; the move speed by the in-combat convention (permanent price x share of the fight x 0.5).',
          sourceKeys: ['BonusASMelee', 'BonusASRanged', 'BonusMSMelee', 'BonusMSRanged', 'HasteDuration', 'Cooldown'],
          combatOnly: true,
        },
      ],
    },
  ],
  modelNotes: 'Whether the ultimate is available is not read from the champion kit here: the uptime tunable covers it. A champion with a very short or toggled ultimate (cooldown under 30 s) can keep Overdrive up for most of every fight.',
};

export default model;
