import type { ItemModel } from '../types.ts';

// Lord Dominik's Regards (3036) - legendary, 3300 g
// Stats: attackDamage 35, critChancePercent 25, armorPenPercent 35
// Item limit groups: LastWhisper (with Black Cleaver, Terminus, Mortal Reminder, Last Whisper, Serylda's Grudge)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3036#0 Giant Slayer: Deal up to 15% bonus damage against champions based on their bonus Health. Maximum damage bonus reached at 1500 bonus Health.
//       MaxBonusDamagePercent (constant) value: 15, raw: 0.15, displayMultiplier: 100
//       MaxBonusHealth (constant) value: 1500

const model: ItemModel = {
  itemId: 3036,
  name: "Lord Dominik's Regards",
  reviewedPatch: '16.23.1',
  textHash: 'ff1723d66af9',
  passives: [
    {
      ref: '3036#0', name: 'Giant Slayer', kind: 'passive',
      effects: [
        {
          id: 'giant-slayer', label: 'Up to 15% bonus damage, 1% per 100 bonus health of the target', grade: 'B', type: 'damageAmp',
          // MaxBonusDamagePercent ÷ MaxBonusHealth = 15% ÷ 1500 = 0.01% per point of the target's BONUS health.
          // The scenario only knows the target's maximum health, so bonus health = max health − a typical champion's
          // base health at the scenario level: the roster mean from data/generated/champion-kits.json, levels 1-18
          // (616, 691, 770, 852, 938, 1027, 1120, 1217, 1318, 1422, 1529, 1641, 1756, 1874, 1997, 2122, 2252, 2385),
          // entered below as −0.01 × that health.
          percent: {
            base: [-6.16, -6.91, -7.7, -8.52, -9.38, -10.27, -11.2, -12.17, -13.18, -14.22, -15.29, -16.41, -17.56, -18.74, -19.97, -21.22, -22.52, -23.85],
            ratios: [{ stat: 'targetMaxHealth', coeff: 0.01 }],
            cap: 15,
          },
          appliesTo: 'all', uptime: 1,
          notes: 'The bonus depends on the target\'s bonus health, which the scenario does not carry. It is taken as the target\'s maximum health minus the average champion\'s base health at that level (1529 at level 11), so it follows the preset: about 2% against the mid-game squishy target, 8% against the bruiser, the full 15% against late-game bruisers and tanks. A custom target with less health than a naked champion would give a negative bonus.',
          sourceKeys: ['MaxBonusDamagePercent', 'MaxBonusHealth'],
        },
      ],
    },
  ],
  modelNotes: 'Giant Slayer amplifies your own damage only; other items\' procs are not amplified (engine rule for all amplifiers).',
};

export default model;
