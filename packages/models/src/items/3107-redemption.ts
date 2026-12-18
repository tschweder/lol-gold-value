import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Redemption (3107) - legendary, 2300 g
// Stats: abilityPower 30, abilityHaste 15, baseManaRegenPercent 100, healShieldPowerPercent 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   3107#0 [active] Intervention (cooldown 90 s): Restore 150 - 350 (ally) Health to allied units and deal 10% max Health true damage to enemy champions after 2.5 seconds.
//       Cooldown (constant) value: 90
//       HealMin (constant) value: 150
//       HealMax (constant) value: 350
//       DamageToChampions (constant) value: 10, raw: 0.1, displayMultiplier: 100
//   hidden values: {"AOESize":550,"CastRange":5500,"DiminishedEffect":0.5,"DiminishedTimer":8,"HPRegenIncrease":0.25,"BaseManaRegen":0.25}

const model: ItemModel = {
  itemId: 3107,
  name: 'Redemption',
  reviewedPatch: '16.23.1',
  textHash: '504f89022ae6',
  tunables: {
    healLanded: { label: 'Share of the heal that lands', default: 0.7, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The beam heals everyone in a 550-unit circle 2.5 s after you cast it. The model counts you and the scenario\'s 2 allies; 0.7 says about two of those three are inside and not already at full health.' },
    enemiesCaught: { label: 'Enemy champions caught by the beam per fight', default: 0.25, min: 0, max: 3, step: 0.25, unit: 'per fight', help: 'The beam is aimed at allies and enemies have 2.5 s to step out: one enemy caught every other cast (0.5), and with the 90 s cooldown the active is ready in half of the fights (the heal line uses the same 0.5 casts per fight): 0.5 x 0.5 = 0.25.' },
  },
  referenceUsers: HINT.enchanter,
  passives: [
    {
      ref: '3107#0', name: 'Intervention', kind: 'active',
      effects: [
        {
          id: 'heal', label: 'Heal allies in the area for 150 to 350', grade: 'B', type: 'heal', beneficiary: 'team',
          amount: { base: [150, 161.76, 173.53, 185.29, 197.06, 208.82, 220.59, 232.35, 244.12, 255.88, 267.65, 279.41, 291.18, 302.94, 314.71, 326.47, 338.24, 350] },
          trigger: { kind: 'periodic', cooldown: 90 }, effectiveness: { $t: 'healLanded' },
          notes: 'The heal scales with the level of the ally it lands on; the game constants give only the two ends (150 and 350), so the values in between are spread evenly over levels 1 to 18 and read at your own level. Your heal and shield power applies, including the 10% on the item.',
          sourceKeys: ['HealMin', 'HealMax', 'Cooldown', 'AOESize'],
        },
        {
          id: 'damage', label: '10% max health true damage to enemy champions in the area', grade: 'B', type: 'damage', damageType: 'true',
          amount: {}, targetHealth: { stat: 'targetMaxHealth', coeff: 0.1 },
          trigger: { kind: 'oncePerFight', times: { $t: 'enemiesCaught' } },
          notes: 'Counted per enemy champion actually caught in the circle, which is the tunable; the area multiplier of the scenario is not applied on top.',
          sourceKeys: ['DamageToChampions', 'Cooldown', 'AOESize'],
        },
      ],
    },
  ],
  modelNotes: 'The cast range (5500) lets you help a fight you are not in, and the beam grants sight; neither is modelled. The game data lists the item at 2300 g; the wiki still says 2250.',
};

export default model;
