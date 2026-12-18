import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Verdant Barrier (4632) - epic, 1600 g
// Stats: abilityPower 40, magicResist 25
// Item limit groups: {3fcdbdac} (with Edge of Night, Banshee's Veil)
//
// Passive texts and bin values (data/research/sr-items.json):
//   4632#0 Annul (cooldown 60 s): Grants a Spell Shield that blocks the next enemy Ability.
//       Cooldown (constant) value: 60
//   hidden values: {"MagicResistPerStack":0.3,"Period":60,"MaxMR":9,"CooldownReductionAmount":0.05,"SpellShieldCooldown":60}

const model: ItemModel = {
  itemId: 4632,
  name: 'Verdant Barrier',
  reviewedPatch: '16.23.1',
  textHash: 'a9b0b203ae29',
  tunables: {
    spellShieldGold: { label: 'Value of the spell shield', default: 300, min: 0, max: 1200, step: 50, unit: 'g', help: 'Judgment call. Blocks one enemy ability about once per fight (60 s cooldown that restarts when champions damage you); see the rationale on the effect.' },
  },
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '4632#0', name: 'Annul', kind: 'passive', uniqueGroup: 'Annul',
      effects: [
        {
          id: 'spell-shield', label: 'Spell shield: blocks the next enemy ability', grade: 'C', type: 'utility', kind: 'spellShield', estimateGold: { $t: 'spellShieldGold' },
          rationale: 'Market price: the item costs 1600 g for 1300 g of stats (40 ability power, 25 magic resist) and this is its only effect, so the shop charges 300 g for it. Cross-check by outcome: one blocked ability is about 250 damage at the mid-game presets, or about 670 g at the health price (2.67 g), counted at about 45% because enemies often break the shield with their cheapest spell and the 60 s cooldown restarts whenever champions damage you.',
          sourceKeys: ['Cooldown'],
        },
      ],
    },
  ],
  modelNotes: 'The hidden bin values (MagicResistPerStack, MaxMR, CooldownReductionAmount) belong to an older version of the item and do not appear in the tooltip or on the wiki; they are not modelled.',
};

export default model;
