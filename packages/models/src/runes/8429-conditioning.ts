import type { RuneModel } from '../types.ts';

// Conditioning (8429) - Resolve, row 2
//
// Text (data/generated/runes.json):
//   After 12 minutes gain 8 (+ 3% armor) Armor and 8 (+ 3% magic resist) Magic Resist.
//
// Bin values:
//   ArmorBase (constant) value: 8
//   MRBase (constant) value: 8
//   ExtraResist (constant) value: 0.03
//   Range (constant) value: 800
//   MinutesRequired (constant) value: 12, modes: {"NEXUSBLITZ":6,"URF":6,"ARAM":8,"KINGPORO":8,"SWIFTPLAY":8}
//   ArmorCalcTooltip (calculation) perLevel: [8, 8, 8, …, 8], ratios: [{"stat":"armor","coeff":0.03}], display: "8 (+ 3% armor)", source: "bin"
//   MagicResistCalcTooltip (calculation) perLevel: [8, 8, 8, …, 8], ratios: [{"stat":"mr","coeff":0.03}], display: "8 (+ 3% magic resist)", source: "bin"
//
// End-of-game stats: var1 = Percent of game active (other); var2 = Total Bonus Armor (other); var3 = Total Bonus Magic Resist (other)

const model: RuneModel = {
  runeId: 8429,
  name: 'Conditioning',
  reviewedPatch: '16.23.1',
  textHash: 'aa2f4cbcc907',
  tunables: {
    conditioningActive: { label: 'Past 12 minutes', default: 1, min: 0, max: 1, step: 1, unit: '0 or 1', byStage: { early: 0, mid: 1, late: 1, full: 1 }, help: 'The resists switch on at 12 minutes: off in the early preset (level 6, about 6 minutes in), on from the mid preset (level 11) on.' },
  },
  effects: [
    {
      id: 'resists', label: 'After 12 minutes: 8 (+3% armor) armor and 8 (+3% magic resist) magic resist', grade: 'B', type: 'stat',
      stats: {
        armor: { base: 8, ratios: [{ stat: 'armor', coeff: 0.03 }] },
        magicResist: { base: 8, ratios: [{ stat: 'mr', coeff: 0.03 }] },
      },
      uptime: { $t: 'conditioningActive' },
      notes: 'The 3% is of total armor / magic resist, read from the sheet before the rune\'s own bonus.',
      sourceKeys: ['ArmorBase', 'MRBase', 'ExtraResist', 'MinutesRequired', 'ArmorCalcTooltip', 'MagicResistCalcTooltip'],
    },
  ],
  modelNotes: 'The bin\'s Range (800) is not in the text and is not used.',
};

export default model;
