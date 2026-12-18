import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Ardent Censer (3504) - legendary, 2200 g
// Stats: abilityPower 45, moveSpeedPercent 4, baseManaRegenPercent 125, healShieldPowerPercent 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   3504#0 Sanctify: Healing or Shielding an ally enhances you both for 6 seconds, granting 25% Attack Speed and 20 magic damage On-Hit.
//       Duration (constant) value: 6
//       AttackSpeedMin (constant) value: 25, raw: 0.25, displayMultiplier: 100
//       OnHitMin (constant) value: 20

const model: ItemModel = {
  itemId: 3504,
  name: 'Ardent Censer',
  reviewedPatch: '16.23.1',
  textHash: 'bb77956b95c8',
  tunables: {
    buffUptime: { label: 'Sanctify uptime', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the fight the 6 s buff is active on you and on each ally you heal or shield.' },
  },
  referenceUsers: HINT.enchanter,
  passives: [
    {
      ref: '3504#0', name: 'Sanctify', kind: 'passive',
      effects: [
        {
          id: 'buff', label: '25% attack speed and 20 magic on-hit for you', grade: 'B', type: 'stat', beneficiary: 'self',
          stats: { attackSpeedPercent: 25, onHitDamage: 20 }, uptime: { $t: 'buffUptime' },
          notes: 'Needs a heal or shield on another ally (`requires`). Your own share, priced with your stat fit.',
          sourceKeys: ['AttackSpeedMin', 'OnHitMin', 'Duration'],
          requires: { allyHealOrShield: true },
        },
        {
          id: 'buff-ally', label: '25% attack speed and 20 magic on-hit for the ally you heal or shield', grade: 'B', type: 'stat', beneficiary: 'oneAlly',
          stats: { attackSpeedPercent: 25, onHitDamage: 20 }, uptime: { $t: 'buffUptime' },
          notes: 'The buff is pairwise: you and the ally you healed or shielded. Counted on exactly one ally (most enchanters keep it on one target), at the stat price times how much of that stat a typical ally can use (the roster mean of its fit).',
          sourceKeys: ['AttackSpeedMin', 'OnHitMin', 'Duration'],
          requires: { allyHealOrShield: true },
        },
      ],
    },
  ],
};

export default model;
