import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Thornmail (3075) - legendary, 2450 g
// Stats: health 150, armor 75
// Item limit groups: {87f1e822} (with Bramble Vest)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3075#0 Thorns: When struck by an Attack, deal 20 + 0.1 x armor:bonus magic damage to the attacker and apply 40% Wounds for 3 seconds if they are a champion.
//       TotalDamage (calculation) flat: 20, ratios: [{"per":"armor:bonus","coefficient":0.1}]
//       GrievousAmount (constant) value: 40, raw: 0.4, displayMultiplier: 100
//       GrievousDuration (constant) value: 3
//   hidden values: {"EnhancedGrievousAmount":0.4}

const model: ItemModel = {
  itemId: 3075,
  name: 'Thornmail',
  reviewedPatch: '16.23.1',
  textHash: '8ce498cac7de',
  tunables: {
    attacksTaken: { label: 'Basic attacks taken per fight', default: 5, min: 0, max: 20, step: 1, unit: 'attacks', help: 'Champion basic attacks that hit you in one fight. 5 matches the fight model (1.5 hits a second for 10 s, half of them physical, 70% of those basic attacks). A marksman focusing you alone lands 10 or more.' },
    woundsGold: { label: 'Value of 40% Grievous Wounds', default: 275, min: 0, max: 1200, step: 25, unit: 'g', help: 'One value for every Grievous Wounds item (convention). Worth nothing against a team without healing and several times more against heavy healing; see the rationale on the effect.' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '3075#0', name: 'Thorns', kind: 'passive', uniqueGroup: 'Thorns',
      effects: [
        {
          id: 'reflect', label: 'Reflect 20 (+10% bonus armor) magic damage per attack taken', grade: 'B', type: 'damage', damageType: 'magic',
          amount: { base: 20, ratios: [{ stat: 'bonusArmor', coeff: 0.1 }] },
          trigger: { kind: 'oncePerFight', times: { $t: 'attacksTaken' } },
          notes: "Bonus armor includes the item's own 75.",
          sourceKeys: ['TotalDamage'],
        },
        {
          id: 'wounds', label: '40% Grievous Wounds on attackers for 3 s', grade: 'C', type: 'utility', kind: 'antiHeal', estimateGold: { $t: 'woundsGold' },
          rationale: 'One value for every item that applies Grievous Wounds: 275 g, what Executioner\'s Calling charges for it (800 g for 15 attack damage worth 525 g; Oblivion Orb charges 300 g by the same sum, Bramble Vest 200 g on top of its armor). Cross-check: an enemy who heals 300 health during the fight loses 120 of it, which is 320 g at the health price. Enemy healing is not in the fight model, so this is an average over opponents: nothing against a team without healing, several times more against Soraka, Aatrox or Vladimir. Counted once per build (unique group Grievous Wounds). Thorns applies it only to champions who basic-attack you; by convention it is still the one value.',
          sourceKeys: ['GrievousAmount', 'GrievousDuration'],
          uniqueGroup: 'Grievous Wounds',
        },
      ],
    },
  ],
  modelNotes: 'Grievous Wounds from different items do not stack: the Wounds line carries the unique group Grievous Wounds, so a build with Thornmail and another Grievous Wounds item counts the Wounds estimate once, while the reflect (unique group Thorns, shared with Bramble Vest) is still counted. Reflect damage against minions and monsters is not valued.',
};

export default model;
