import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Mikael's Blessing (3222) - legendary, 2300 g
// Stats: health 250, abilityHaste 15, baseManaRegenPercent 100, healShieldPowerPercent 12
//
// Passive texts and bin values (data/research/sr-items.json):
//   3222#0 [active] Purify (cooldown 120 s): Remove all crowd control debuffs (excluding Airborne and Suppression) from an ally champion and restore 100 - 250 (ally) Health.
//       Cooldown (constant) value: 120
//       HealAmountMin (constant) value: 100
//       HealAmountMax (constant) value: 250
//   hidden values: {"CleanseCooldown":120}

const model: ItemModel = {
  itemId: 3222,
  name: "Mikael's Blessing",
  reviewedPatch: '16.23.1',
  textHash: '5eb75e6c36bd',
  tunables: {
    cleanseGold: { label: 'Value of removing crowd control from an ally', default: 350, min: 0, max: 1200, step: 50, unit: 'g', help: 'Judgment call. Removing crowd control from an ally (or yourself), ready in 43% of the fights (120 s cooldown); see the rationale on the effect.' },
  },
  referenceUsers: HINT.enchanter,
  passives: [
    {
      ref: '3222#0', name: 'Purify', kind: 'active',
      effects: [
        {
          id: 'cleanse', label: 'Remove crowd control from an ally', grade: 'C', type: 'utility', kind: 'cleanse', estimateGold: { $t: 'cleanseGold' },
          rationale: 'Market comparable: Quicksilver Sash sells a self-cleanse on a 90 s cooldown for 1300 g with 30 magic resist (600 g), so the shop prices that cleanse, ready in half of the fights, at about 700 g. Purify has a 120 s cooldown: ready in 90 / (90 + 120) = 43% of the fights instead of 50% (x 0.86 = 600 g), it does not remove Suppression, and it must be cast on the right ally at the right moment from 650 range (x about 0.6): 350 g.',
          sourceKeys: ['Cooldown', 'CleanseCooldown'],
        },
        {
          id: 'heal', label: 'Heal the target for 100 to 250', grade: 'B', type: 'heal', beneficiary: 'oneAlly',
          amount: { base: [100, 108.82, 117.65, 126.47, 135.29, 144.12, 152.94, 161.76, 170.59, 179.41, 188.24, 197.06, 205.88, 214.71, 223.53, 232.35, 241.18, 250] },
          trigger: { kind: 'periodic', cooldown: 120 },
          notes: 'The heal scales with the level of the ally; the game constants give only the two ends (100 and 250), so the values in between are spread evenly over levels 1 to 18 and read at your own level. Exactly one ally (`oneAlly`), whatever the scenario\'s allies in range. With a 120 s cooldown it is available in three fights out of four.',
          sourceKeys: ['HealAmountMin', 'HealAmountMax', 'Cooldown'],
        },
      ],
    },
  ],
  modelNotes: 'The cleanse is a judgment call anchored on the Quicksilver Sash price. Its real value depends entirely on the enemy team having crowd control worth removing. Purify can also be cast on yourself (wiki); the heal is counted on an ally only.',
};

export default model;
