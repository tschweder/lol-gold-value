import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Tear of the Goddess (3070) - starter, 400 g
// Stats: mana 240
// Item limit groups: TearItems (with Winter's Approach, Archangel's Staff, Manamune, Whispering Circlet)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3070#0 Manaflow (cooldown 8 s): Landing Abilities grants 3 max Mana (doubled vs. champions), up to 360.
//       ManaChargeAmmoCD (constant) value: 8
//       ManaChargeMaxAmmo (constant) value: 4
//       ManaPerCharge (constant) value: 3
//       MaxMana (constant) value: 360
//   3070#1 Helping Hand: Attacks deal an additional 5 physical damage to minions.
//       BonusMinionDamage (constant) value: 5
//   hidden values: {"TakedownMana":0,"InternalCDPerCastID":6.5}

const model: ItemModel = {
  itemId: 3070,
  name: 'Tear of the Goddess',
  reviewedPatch: '16.23.1',
  textHash: 'b823e6de47e1',
  tunables: {
    manaflowMana: { label: 'Average Manaflow bonus mana', default: 180, min: 0, max: 360, step: 20, unit: 'mana', help: 'Bonus maximum mana from Manaflow, averaged over the time you own the Tear. It starts at 0 and caps at 360; one charge every 8 s gives 3 mana (6 against champions), so the cap takes roughly 10 to 15 minutes.' },
  },
  referenceUsers: HINT.mana,
  passives: [
    {
      ref: '3070#0', name: 'Manaflow', kind: 'passive', uniqueGroup: 'Manaflow',
      effects: [
        {
          id: 'mana-stacks', label: 'Up to 360 bonus mana from landing abilities', grade: 'B', type: 'stat',
          stats: { mana: 1 }, uptime: 1, stacks: { max: 360, average: { $t: 'manaflowMana' } },
          notes: 'One charge every 8 s (4 held); a charge gives 3 mana, 6 against champions. The average is a tunable because the stacks build over the game.',
          sourceKeys: ['ManaPerCharge', 'ManaChargeAmmoCD', 'ManaChargeMaxAmmo', 'MaxMana'],
        },
      ],
    },
    {
      ref: '3070#1', name: 'Helping Hand', kind: 'passive',
      effects: [{ id: 'minions', label: 'Bonus damage to minions', grade: 'C', type: 'ignored', reason: 'Minion-only: no value in a champion fight.' }],
    },
  ],
  modelNotes: 'The stacks carry over into the items the Tear builds into (Manamune, Archangel\'s Staff, Winter\'s Approach, Whispering Circlet); that head start is not credited here.',
};

export default model;
