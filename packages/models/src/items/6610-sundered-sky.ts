import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Sundered Sky (6610) - legendary, 3100 g
// Stats: health 400, attackDamage 40, abilityHaste 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   6610#0 Lightshield Strike (cooldown 10 s): Your first Attack against a champion Critically Strikes for 80% of your normal Critical Strike damage and restores 0.9 x attackDamage:base (melee) / 0.45 x attackDamage:base (ranged) plus 4% of missing Health.
//       Cooldown (constant) value: 10
//       CritModifier (constant) value: 80, raw: 0.8, displayMultiplier: 100
//       HealADSplit (calculation) flat: 0, ratios: [{"per":"attackDamage:base","coefficient":0.9}], ranged{flat: 0, ratios: [{"per":"attackDamage:base","coefficient":0.45}]}
//       MissingHealthHeal (constant) value: 4, raw: 0.04, displayMultiplier: 100

const model: ItemModel = {
  itemId: 6610,
  name: 'Sundered Sky',
  reviewedPatch: '16.23.1',
  textHash: '383e494fb54b',
  tunables: {
    missingHealthShare: { label: 'Your missing health when the strike lands', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share of max health', help: 'The heal includes 4% of your missing health. 0.5 = you are at half health on average when Lightshield Strike triggers; the first strike of a fight at full health gets none of it.' },
  },
  referenceUsers: HINT.fighterMelee,
  passives: [
    {
      ref: '6610#0', name: 'Lightshield Strike', kind: 'passive',
      effects: [
        {
          id: 'crit', label: 'First attack on a champion crits for 80% of crit damage', grade: 'B', type: 'damage', damageType: 'physical',
          // 200% crit multiplier × 80% = 160% AD, i.e. 60% AD more than a normal attack (the wiki's patch notes state 160%)
          amount: { ratios: [{ stat: 'ad', coeff: 0.6 }] },
          trigger: { kind: 'periodic', cooldown: 10 },
          notes: 'A guaranteed critical strike at 80% of the normal 200%: 160% AD instead of 100%, so 60% AD of extra damage. The cooldown is 10 s per target, counted as one strike per fight; a second enemy in reach gives a second strike. Bonus crit damage would raise it, and on a champion with crit chance part of this is damage the attack might have dealt anyway.',
          sourceKeys: ['CritModifier', 'Cooldown'],
        },
        {
          id: 'heal-ad', label: 'Strike heals 90% (melee) / 45% (ranged) of base AD', grade: 'B', type: 'heal',
          amount: { ratios: [{ stat: 'baseAd', coeff: 0.9, rangedCoeff: 0.45 }] },
          trigger: { kind: 'periodic', cooldown: 10 },
          sourceKeys: ['HealADSplit', 'Cooldown'],
        },
        {
          id: 'heal-missing', label: 'Strike heals 4% of missing health', grade: 'B', type: 'heal',
          amount: { ratios: [{ stat: 'maxHealth', coeff: 0.04 }] },
          trigger: { kind: 'periodic', cooldown: 10 }, effectiveness: { $t: 'missingHealthShare' },
          notes: 'The schema has no ratio on your own missing health, so this is 4% of max health × the share of health you are missing (the tunable; the step below shows it as the share used). Max health includes the item\'s 400.',
          sourceKeys: ['MissingHealthHeal'],
        },
      ],
    },
  ],
  modelNotes: 'The wiki adds that healing beyond full health becomes bonus health for 8 s; the in-game tooltip and the game values do not mention it, and it is not modelled. Only one strike per fight is counted although the cooldown is per target.',
};

export default model;
