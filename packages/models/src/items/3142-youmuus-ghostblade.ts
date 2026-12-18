import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Youmuu's Ghostblade (3142) - legendary, 2800 g
// Stats: attackDamage 55, moveSpeedPercent 4, lethality 18
//
// Passive texts and bin values (data/research/sr-items.json):
//   3142#0 Haunt: Gain 20 (melee) / 10 (ranged) Move Speed while out of combat.
//       OOCMS (calculation) flat: 20, ranged{flat: 10}
//   3142#1 [active] Wraith Step (cooldown 45 s): Gain 20 (melee) / 15 (ranged)% Move Speed and Ghosting for 6 (melee) / 4.002 (ranged) seconds.
//       Cooldown (constant) value: 45
//       MeleeItemCalcValueB (constant) value: 20
//       RangedItemCalcValueB (constant) value: 15
//       Duration (calculation) flat: 6, ranged{flat: 4.002}
//   hidden values: {"LethalityAmount":18,"CombatTimer":3,"DurationNDV":6,"OOCMSndv":20}

const model: ItemModel = {
  itemId: 3142,
  name: "Youmuu's Ghostblade",
  reviewedPatch: '16.23.1',
  textHash: '2e0696bf65f2',
  tunables: {
    outOfCombatShare: { label: 'Time out of combat', default: 0.8, min: 0, max: 1, step: 0.05, unit: 'share of time', help: 'Share of the game you have not been in combat with an enemy champion for 3 s: walking to lane, roaming, farming.' },
    ghostingGold: { label: 'Value of Ghosting during Wraith Step', default: 25, min: 0, max: 150, step: 5, unit: 'g', help: 'Judgment call. No unit collision for a few seconds per fight; see the rationale on the effect.' },
  },
  referenceUsers: HINT.adAssassin,
  passives: [
    {
      ref: '3142#0', name: 'Haunt', kind: 'passive',
      effects: [
        {
          id: 'haunt', label: '20 (melee) / 10 (ranged) move speed out of combat', grade: 'B', type: 'stat',
          stats: { moveSpeedFlat: { base: 20, ranged: 10 } }, uptime: { $t: 'outOfCombatShare' },
          notes: 'Does nothing in a fight; valued at the wiki move speed price for the share of the game it is active.',
          sourceKeys: ['OOCMS', 'CombatTimer'],
        },
      ],
    },
    {
      ref: '3142#1', name: 'Wraith Step', kind: 'active',
      effects: [
        {
          id: 'wraith-step', label: 'Active: 20% (melee) / 15% (ranged) move speed for 6 s / 4 s', grade: 'B', type: 'stat',
          stats: { moveSpeedPercent: { base: 20, ranged: 15 } }, uptime: { melee: 0.4, ranged: 0.27 },
          notes: 'One use per fight when it is ready: 6 s (melee) or 4 s (ranged) of a 10 s fight, ready in 90 / (90 + 45) = two thirds of the fights (45 s cooldown). In-combat move speed convention: the permanent move speed price x the share of the fight it is active x 0.5.',
          sourceKeys: ['MeleeItemCalcValueB', 'RangedItemCalcValueB', 'Duration', 'Cooldown'],
          combatOnly: true,
        },
        {
          id: 'ghosting', label: 'Active: Ghosting for the duration', grade: 'C', type: 'utility', kind: 'mobility', estimateGold: { $t: 'ghostingGold' },
          rationale: 'Priced against Phantom Dancer, where permanent Ghosting is estimated at 100 g (about 2% move speed at 65.1 g per 1%). Here it is active for 6 of every 45 s at best, but in the seconds you run at a target, when collision matters most: counted at a quarter, 25 g.',
          sourceKeys: ['Duration'],
        },
      ],
    },
  ],
};

export default model;
