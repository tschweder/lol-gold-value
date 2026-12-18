import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Banshee's Veil (3102) - legendary, 3000 g
// Stats: abilityPower 105, magicResist 40
// Item limit groups: {3fcdbdac} (with Verdant Barrier, Edge of Night)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3102#0 Annul (cooldown 40 s): Grants a Spell Shield that blocks the next enemy Ability.
//       Cooldown (constant) value: 40

const model: ItemModel = {
  itemId: 3102,
  name: "Banshee's Veil",
  reviewedPatch: '16.23.1',
  textHash: 'a9b0b203ae29',
  tunables: {
    spellShieldGold: { label: 'Value of the spell shield', default: 400, min: 0, max: 1200, step: 50, unit: 'g', help: 'Judgment call. Blocks one enemy ability about once per fight (40 s cooldown that restarts when champions damage you); see the rationale on the effect.' },
  },
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '3102#0', name: 'Annul', kind: 'passive', uniqueGroup: 'Annul',
      effects: [
        {
          id: 'spell-shield', label: 'Spell shield: blocks the next enemy ability', grade: 'C', type: 'utility', kind: 'spellShield', estimateGold: { $t: 'spellShieldGold' },
          rationale: 'Two anchors. Market: Verdant Barrier costs 1600 g for 1300 g of stats, so the shop prices the same shield on a 60 s cooldown at 300 g. Outcome: one blocked ability is about 250 damage at the mid-game presets (a seventh of a typical champion\'s 1850 damage per fight), or about 670 g at the health price (2.67 g), counted at about 60% because enemies often break the shield with their cheapest spell, though it sometimes stops a decisive crowd control instead. Both give 300 to 400 g; the 40 s cooldown (1.5 times as often as Verdant Barrier outside the one-fight-per-90 s rhythm) puts this one at the top of that range.',
          sourceKeys: ['Cooldown'],
        },
      ],
    },
  ],
  modelNotes: 'The cooldown restarting on champion damage is not modelled separately; it is part of why the estimate is discounted.',
};

export default model;
