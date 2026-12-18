import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Imperial Mandate (4005) - legendary, 2400 g
// Stats: abilityPower 60, abilityHaste 15, baseManaRegenPercent 150
//
// Passive texts and bin values (data/research/sr-items.json):
//   4005#0 Control: Gain 20 Ability Haste for your abilities with Immobilizing effects.
//       ImmobilizingAbilityAH (constant) value: 20
//   4005#1 Command: On Immobilizing an enemy champion, mark them as 7% Vulnerable for 4 seconds.
//       DamageAmp (constant) value: 7, raw: 0.07, displayMultiplier: 100
//       DamageAmpDuration (constant) value: 4

const model: ItemModel = {
  itemId: 4005,
  name: 'Imperial Mandate',
  reviewedPatch: '16.23.1',
  textHash: '2b99c19f5afd',
  tunables: {
    immobilizingShare: { label: 'Share of your casts that immobilise', default: 0.35, min: 0, max: 1, step: 0.05, unit: 'share of abilities', help: 'The 20 ability haste only applies to abilities with an immobilising effect. 0.35 = about one ability in three (one of Q/W/E, or one basic ability and the ultimate).' },
    vulnerableUptime: { label: 'Damage that lands on Vulnerable enemies', default: 0.35, min: 0, max: 1, step: 0.05, unit: 'share of damage', help: 'Share of your team\'s damage that hits an enemy while your 4 s mark is on them. One or two immobilising abilities per fight on the focused target is about 0.35.' },
  },
  referenceUsers: HINT.support,
  passives: [
    {
      ref: '4005#0', name: 'Control', kind: 'passive',
      effects: [
        {
          id: 'haste', label: '20 ability haste on immobilising abilities', grade: 'B', type: 'stat',
          stats: { abilityHaste: 20 }, uptime: { $t: 'immobilizingShare' },
          notes: 'The kit data does not say which abilities immobilise, so the haste is counted on a tunable share of all abilities instead of on the right ones.',
          sourceKeys: ['ImmobilizingAbilityAH'],
        },
      ],
    },
    {
      ref: '4005#1', name: 'Command', kind: 'passive',
      effects: [
        {
          id: 'vulnerable', label: 'Immobilised enemies take 7% more damage for 4 s', grade: 'B', type: 'damageAmp', beneficiary: 'team',
          percent: 7, appliesTo: 'all', uptime: { $t: 'vulnerableUptime' },
          notes: 'The mark increases damage from all sources, so your own damage and each ally\'s are counted (allies as a plain percentage). The uptime is a judgment: the model has no crowd-control data to derive it from.',
          sourceKeys: ['DamageAmp', 'DamageAmpDuration'],
        },
      ],
    },
  ],
  modelNotes: 'Both passives depend on how much crowd control the holder has, which the kit data does not carry: a champion without immobilising abilities gets nothing from this item\'s passives, but the model still credits the defaults.',
};

export default model;
