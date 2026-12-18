import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Knight's Vow (3109) - legendary, 2300 g
// Stats: health 200, armor 40, abilityHaste 10, baseHealthRegenPercent 100
//
// Passive texts and bin values (data/research/sr-items.json):
//   3109#0 Sacrifice: While near your Worthy ally, take 14% of the damage they receive and heal for 12% of the damage they deal to champions.
//       DamageRedirection (constant) value: 14, raw: 0.14, displayMultiplier: 100
//       AllyHealingConversion (constant) value: 12, raw: 0.12, displayMultiplier: 100
//   3109#1 [active] Pledge (cooldown 60 s): Designate an ally as Worthy.
//       Cooldown (constant) value: 60
//   hidden values: {"DamageRedirectionThreshold":0.3,"TetherRange":1250}

const model: ItemModel = {
  itemId: 3109,
  name: "Knight's Vow",
  reviewedPatch: '16.23.1',
  textHash: '9977b387f44d',
  tunables: {
    redirectGold: { label: 'Value of taking 14% of your ally\'s damage', default: 300, min: 0, max: 800, step: 25, unit: 'g', help: 'Judgment call. The damage is moved from your Worthy ally to you, not removed; see the rationale on the effect.' },
    allyDamageHundreds: { label: "Worthy ally's damage to champions per fight (hundreds)", default: 15, min: 0, max: 50, step: 1, unit: '× 100 damage', help: 'Damage your Worthy ally deals to champions in one fight while tethered, after resistances, in hundreds. You heal for 12% of it: 15 means 1500 damage and a 180 heal. A typical champion deals about 1850 per fight at mid game.' },
  },
  referenceUsers: HINT.support,
  passives: [
    {
      ref: '3109#0', name: 'Sacrifice', kind: 'passive',
      effects: [
        {
          id: 'redirect', label: 'Take 14% of the damage your Worthy ally receives', grade: 'C', type: 'utility', kind: 'other', estimateGold: { $t: 'redirectGold' },
          rationale: 'Redirecting 14% of the physical and magic damage gives the Worthy ally about 15% more effective health, about 730 g at the model\'s 47.6 g per 1% of effective health. The same raw damage then lands on you, so in plain effective health the trade is zero-sum. It is counted at 40% of the ally\'s gain (300 g) because the damage moves from the champion the enemy wants to kill to the one with more health and resistances; it is not more because it stops when you drop below 30% health and needs you within 1250 units.',
          sourceKeys: ['DamageRedirection', 'DamageRedirectionThreshold', 'TetherRange'],
        },
        {
          id: 'ally-damage-heal', label: 'Heal for 12% of the damage your Worthy ally deals to champions', grade: 'B', type: 'heal',
          // 12 health per 100 damage the ally deals; the tunable is the ally's damage in hundreds
          amount: { base: 12 },
          trigger: { kind: 'oncePerFight', times: { $t: 'allyDamageHundreds' } },
          notes: 'The schema cannot read an ally\'s damage, so it is a tunable (in hundreds of damage per fight) and does not follow the scenario.',
          sourceKeys: ['AllyHealingConversion'],
        },
      ],
    },
    {
      ref: '3109#1', name: 'Pledge', kind: 'active',
      effects: [
        { id: 'pledge', label: 'Designate an ally as Worthy', grade: 'C', type: 'ignored', reason: 'Only chooses the ally for Sacrifice; its value is counted there. The 60 s cooldown only matters when switching allies.' },
      ],
    },
  ],
  modelNotes: 'The cost of the redirected damage to the holder is not modelled as lost effective health; it is the reason the redirect is a discounted utility estimate rather than a damage reduction for the ally.',
};

export default model;
