import type { ItemModel } from '../types.ts';

// Navori Flickerblade (6675) - legendary, 2650 g
// Stats: attackSpeedPercent 40, critChancePercent 25, moveSpeedPercent 4
//
// Passive texts and bin values (data/research/sr-items.json):
//   6675#0 Transcendence: Attacks reduce Basic Ability cooldowns by 15% of their remaining cooldown.
//       CDRAmount (constant) value: 15, raw: 0.15, displayMultiplier: 100

const model: ItemModel = {
  itemId: 6675,
  name: 'Navori Flickerblade',
  reviewedPatch: '16.23.1',
  textHash: 'd49de19d2bcf',
  tunables: {
    refundOfTotal: { label: 'Cooldown refunded per attack, as a share of the full cooldown', default: 7, min: 0, max: 15, step: 0.5, unit: '% per attack', help: 'Each attack removes 15% of what is LEFT of your basic ability cooldowns. Over a whole cooldown that works like about 7% of the full cooldown per attack (6.5% to 7.5% for 4 to 12 s cooldowns at about one attack per second); 15% would only be right if every attack landed just after the cast.' },
  },
  passives: [
    {
      ref: '6675#0', name: 'Transcendence', kind: 'passive',
      effects: [
        {
          id: 'refund', label: 'Attacks reduce basic ability cooldowns by 15% of their remaining cooldown', grade: 'B', type: 'cooldownRefund', ability: 'basic',
          percent: { $t: 'refundOfTotal' },
          trigger: { kind: 'onHit' },
          notes: 'The game constant is 15% of the REMAINING cooldown per attack. The engine\'s refund is a share of the FULL cooldown per trigger, so the constant is converted: with a attacks per second a cooldown c shrinks to ln(1 + 0.1625·a·c) ÷ (0.1625·a), which for typical attack rates and cooldowns equals a refund of about 7% of the full cooldown per attack. Champions who attack most of the time have little time left to cast (engine rule), so they gain little from shorter cooldowns in this model.',
          sourceKeys: ['CDRAmount'],
        },
      ],
    },
  ],
  modelNotes: 'Only the extra casts are valued. Abilities whose value is not damage (dashes, shields on allies, resets such as Xayah\'s feathers or Sivir\'s spell shield being up more often) gain nothing here.',
};

export default model;
