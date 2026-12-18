import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Umbral Glaive (3179) - legendary, 2800 g
// Stats: attackDamage 60, abilityHaste 15, lethality 18
//
// Passive texts and bin values (data/research/sr-items.json):
//   3179#0 Nightstalker: After being unseen by enemies for 1 second(s), your next attack against a champion deals an additional 50 + 1.5 x lethality:total true damage.
//       OutOfVisionDuration (constant) value: 1
//       ProcDamage (calculation) flat: 50, ratios: [{"per":"lethality:total","coefficient":1.5}]
//   3179#1 Blackout (cooldown 90 s): When you are near enemy Stealth Wards and traps, reveal them for 8 seconds. While revealing wards, your attacks deal 3 (melee) / 2.001 (ranged) damage to them.
//       Cooldown (constant) value: 90
//       Effect2Amount (constant) value: 8
//       TotalWardDamage (calculation) flat: 3, ranged{flat: 2.001}
//   hidden values: {"LethalityAmount":18,"MeleeDamage":3,"RangedDamage":2,"AttackReadyDuration":4}

const model: ItemModel = {
  itemId: 3179,
  name: 'Umbral Glaive',
  reviewedPatch: '16.23.1',
  textHash: 'd896420928e9',
  tunables: {
    ambushesPerFight: { label: 'Nightstalker attacks per fight', default: 0.75, min: 0, max: 3, step: 0.25, unit: 'attacks per fight', help: 'Attacks on a champion made after 1 s out of enemy vision: the opener from fog, a brush or stealth. 0.75 = three fights out of four start that way; champions with stealth can re-arm it during a fight.' },
    blackoutGold: { label: 'Value of the wards Blackout clears', default: 150, min: 0, max: 600, step: 10, unit: 'g', help: 'Vision convention: a Control Ward is 75 g, a Stealth Ward 30 g. Five wards cleared in the 15 minutes the item is held x 30 g.' },
  },
  referenceUsers: HINT.adAssassin,
  passives: [
    {
      ref: '3179#0', name: 'Nightstalker', kind: 'passive',
      effects: [
        {
          id: 'ambush', label: 'First attack from out of vision: 50 + 1.5 per lethality true damage', grade: 'B', type: 'damage', damageType: 'true',
          amount: { base: 50, ratios: [{ stat: 'lethality', coeff: 1.5 }] },
          trigger: { kind: 'oncePerFight', times: { $t: 'ambushesPerFight' } },
          notes: 'Lethality is your total, including the item\'s own 18. The empowered attack stays ready for 4 s after you are seen.',
          sourceKeys: ['ProcDamage', 'OutOfVisionDuration', 'AttackReadyDuration'],
        },
      ],
    },
    {
      ref: '3179#1', name: 'Blackout', kind: 'passive',
      effects: [
        {
          id: 'blackout', label: 'Reveals nearby stealth wards and traps for 8 s (90 s cooldown)', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'blackoutGold' },
          rationale: 'Vision convention: the Control Ward (75 g) is the anchor and a Stealth Ward is counted at 40% of it, 30 g. Clearing an enemy Stealth Ward takes away what that ward was worth: 30 g. The 90 s cooldown allows ten triggers in the 15 minutes the item is held; counted as five wards cleared, 5 x 30 g = 150 g.',
          sourceKeys: ['Cooldown', 'Effect2Amount'],
        },
        { id: 'ward-damage', label: 'Attacks deal 3 (melee) / 2 (ranged) damage to revealed wards', grade: 'C', type: 'ignored', reason: 'Wards only: no value in a champion fight. It is what lets you kill the revealed ward in one or two attacks and is part of the Blackout estimate.' },
      ],
    },
  ],
};

export default model;
