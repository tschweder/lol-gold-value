import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Dawncore (6621) - legendary, 2500 g
// Stats: abilityPower 45, baseManaRegenPercent 100, healShieldPowerPercent 16
//
// Passive texts and bin values (data/research/sr-items.json):
//   6621#0 First Light: Gain 2% Heal and Shield Power and 15 Ability Power per 100% Base Mana Regen.
//       HSPowerPerManaRegen (constant) value: 2, raw: 0.02, displayMultiplier: 100
//       APPerManaRegen (constant) value: 15

const model: ItemModel = {
  itemId: 6621,
  name: 'Dawncore',
  reviewedPatch: '16.23.1',
  textHash: '95c11383f8cd',
  tunables: {
    otherManaRegen: { label: 'Base mana regen from your other items (in 100%)', default: 1.75, min: 0, max: 6, step: 0.25, unit: '× 100%', help: 'First Light pays 2% heal and shield power and 15 ability power per 100% base mana regen. The item\'s own 100% is counted separately; this is everything else you own. 1.75 = a finished support item (75%) and one more enchanter item (100%).' },
  },
  referenceUsers: HINT.enchanter,
  passives: [
    {
      ref: '6621#0', name: 'First Light', kind: 'passive',
      effects: [
        {
          id: 'own-regen', label: "From the item's own 100% mana regen: 2% heal and shield power, 15 ability power", grade: 'A', type: 'stat',
          stats: { healShieldPowerPercent: 2, abilityPower: 15 }, uptime: 1,
          notes: 'Dawncore has 100% base mana regen itself, so this part is always there (the wiki counts it the same way).',
          sourceKeys: ['HSPowerPerManaRegen', 'APPerManaRegen'],
        },
        {
          id: 'other-regen', label: 'Per 100% mana regen from other items: 2% heal and shield power, 15 ability power', grade: 'B', type: 'stat',
          stats: { healShieldPowerPercent: 2, abilityPower: 15 }, uptime: 1, stacks: { max: 6, average: { $t: 'otherManaRegen' } },
          notes: 'The schema has no ratio on base mana regen, so the regen from the rest of your build is a tunable, not read from the build. One "stack" is 100% base mana regen.',
          sourceKeys: ['HSPowerPerManaRegen', 'APPerManaRegen'],
        },
      ],
    },
  ],
  modelNotes: 'First Light scales with all the base mana regen you own. The item\'s own 100% is exact; the rest of the build is a tunable because the schema cannot read base mana regen from the stat sheet, so the value does not change when you add or remove mana regen items in a build.',
};

export default model;
