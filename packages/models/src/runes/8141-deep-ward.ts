import type { RuneModel } from '../types.ts';

// Deep Ward (8141) - Domination, row 2
//
// Text (data/generated/runes.json):
//   Your wards in the enemy jungle are Deep. Deep wards gain +1 extra Health and +30–45s (based on level) increased duration (+45–150s (based on level) for Trinket stealth wards).
//   Level 9: Wards in the river are also Deep.
//
// Bin values:
//   ExtraHealth (constant) value: 1
//   LevelThreshold (constant) value: 9
//   TTDurationIncreaseMin (constant) value: 30
//   TTDurationIncreaseMax (constant) value: 45
//   TTTrinketDurationIncreaseMin (constant) value: 45
//   TTTrinketDurationIncreaseMax (constant) value: 150
//   DurationIncrease (calculation) perLevel: [30, 30.882353, 31.764706, …, 45], ratios: [], display: "30–45 (based on level)", source: "bin"
//   TrinketDurationIncrease (calculation) perLevel: [45, 51.176471, 57.352941, …, 150], ratios: [], display: "45–150 (based on level)", source: "bin"
//
// End-of-game stats: var1 = Deep Wards (other)

const model: RuneModel = {
  runeId: 8141,
  name: 'Deep Ward',
  reviewedPatch: '16.23.1',
  textHash: 'a2f43145888c',
  tunables: {
    visionGold: { label: 'Value of longer-lasting deep wards', default: 60, min: 0, max: 250, step: 5, unit: 'g', help: 'Judgment call. About half of your 6 trinket wards (15 minutes) placed in the enemy jungle or, from level 9, the river, each lasting about twice as long; plus one more hit to clear each deep ward.' },
  },
  effects: [
    {
      id: 'deep-wards', label: 'Wards in the enemy jungle (and river from level 9): +1 health, +30-45 s duration (+45-150 s for trinket wards)', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'visionGold' },
      rationale: 'Vision convention: a Stealth Ward placed = 30 g for its normal 90-120 s. At level 11 a deep trinket ward lasts about 107 s longer, roughly doubling it. If half of the 6 trinket wards placed in 15 minutes are deep, that is about 3 extra ward-lifetimes (90 g); a longer ward is often replaced anyway, so counted at about two thirds: 60 g, which also covers the extra hit (+1 health) enemies need to clear deep wards, Control Wards included. Control Wards already last until destroyed, so their extra duration adds nothing.',
      sourceKeys: ['ExtraHealth', 'LevelThreshold', 'DurationIncrease', 'TrinketDurationIncrease'],
    },
  ],
  modelNotes: 'Vision is outside the champion-fight model; this is the vision convention\'s market estimate.',
};

export default model;
