import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Warden's Mail (3082) - epic, 1000 g
// Stats: armor 40
//
// Passive texts and bin values (data/research/sr-items.json):
//   3082#0 Rock Solid: Reduce incoming damage from champion Attacks by 15.
//       BlockBase (constant) value: 15
//   hidden values: {"MaxHPRatio":0.005,"WardenDamageMax":0.2}

const model: ItemModel = {
  itemId: 3082,
  name: "Warden's Mail",
  reviewedPatch: '16.23.1',
  textHash: 'ad8d7d016d44',
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '3082#0', name: 'Rock Solid', kind: 'passive', uniqueGroup: 'Rock Solid',
      effects: [
        {
          id: 'block', label: 'Basic attacks deal 15 less damage to you', grade: 'B', type: 'damageReduction',
          flatPerHit: { base: 15 }, appliesTo: 'attacks', uptime: 1,
          notes: 'The reduction is capped at 20% of each attack (hidden WardenDamageMax 0.2), so attacks that deal less than 75 after armor are reduced by less than 15; the cap is not modelled. The number of attacks taken comes from the scenario (1.5 hits a second, half physical, 70% of those basic attacks). The hidden MaxHPRatio 0.005 is not in the tooltip and is not used.',
          sourceKeys: ['BlockBase', 'WardenDamageMax'],
        },
      ],
    },
  ],
  modelNotes: 'Also reduces basic attacks from minions, monsters and turrets (the game text says champion attacks, the wiki says all basic damage): not valued either way.',
};

export default model;
