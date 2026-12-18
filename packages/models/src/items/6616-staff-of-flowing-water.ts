import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Staff of Flowing Water (6616) - legendary, 2250 g
// Stats: abilityPower 35, abilityHaste 10, baseManaRegenPercent 125, healShieldPowerPercent 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   6616#0 Rapids: Healing or Shielding an ally grants you both 40 Ability Power and 15 Ability Haste for 6 seconds.
//       APMod (constant) value: 40
//       AHMod (constant) value: 15
//       BuffDuration (constant) value: 6

const model: ItemModel = {
  itemId: 6616,
  name: 'Staff of Flowing Water',
  reviewedPatch: '16.23.1',
  textHash: 'dfcd3293efd1',
  tunables: {
    buffUptime: { label: 'Rapids uptime', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the fight the 6 s buff is active on you and on each ally you heal or shield.' },
  },
  referenceUsers: HINT.enchanter,
  passives: [
    {
      ref: '6616#0', name: 'Rapids', kind: 'passive',
      effects: [
        {
          id: 'buff', label: '40 ability power and 15 ability haste for you', grade: 'B', type: 'stat', beneficiary: 'self',
          stats: { abilityPower: 40, abilityHaste: 15 }, uptime: { $t: 'buffUptime' },
          notes: 'Needs a heal or shield on another ally (`requires`). Your own share, priced with your stat fit.',
          sourceKeys: ['APMod', 'AHMod', 'BuffDuration'],
          requires: { allyHealOrShield: true },
        },
        {
          id: 'buff-ally', label: '40 ability power and 15 ability haste for the ally you heal or shield', grade: 'B', type: 'stat', beneficiary: 'oneAlly',
          stats: { abilityPower: 40, abilityHaste: 15 }, uptime: { $t: 'buffUptime' },
          notes: 'The buff is pairwise: you and the ally you healed or shielded. Counted on exactly one ally (most enchanters keep it on one target), at the stat price times how much of that stat a typical ally can use (the roster mean of its fit).',
          sourceKeys: ['APMod', 'AHMod', 'BuffDuration'],
          requires: { allyHealOrShield: true },
        },
      ],
    },
  ],
  modelNotes: 'The ally share is priced at the stat prices times how much of each stat a typical ally can use (the roster mean of its fit), like Ardent Censer. It assumes you keep the buff on two allies; lower the uptime for a single-target enchanter.',
};

export default model;
