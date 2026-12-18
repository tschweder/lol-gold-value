import type { RuneModel } from '../types.ts';

// Sixth Sense (8137) - Domination, row 2
//
// Text (data/generated/runes.json):
//   Automatically sense a nearby untracked and unseen ward, tracking it for the team.
//   Level 11: Also reveal the ward for 10s.
//   This effect has a 250 second Cooldown.
//
// Bin values:
//   {d3bd04a2} (constant) value: 900
//   MeleeItemCalcValue (constant) value: 250
//   RangedItemCalcValue (constant) value: 250
//   LevelThreshold (constant) value: 11
//   RevealDuration (constant) value: 10
//   ChampRange (calculation) perLevel: [1, 1, 1, …, 1], ratios: [], display: "1 (melee) / 2 (ranged)", source: "bin", ranged: {"perLevel":[2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2],"ratios":[]}
//   {792cf56b} (calculation) perLevel: [1, 1, 1, …, 1], ratios: [], display: "1", source: "bin"
//   {06387172} (calculation) perLevel: [2, 2, 2, …, 2], ratios: [], display: "2", source: "bin"
//
// End-of-game stats: var1 = Wards sensed (other)

const model: RuneModel = {
  runeId: 8137,
  name: 'Sixth Sense',
  reviewedPatch: '16.23.1',
  textHash: '4133cfff942c',
  tunables: {
    visionGold: { label: 'Value of the wards sensed', default: 45, min: 0, max: 200, step: 5, unit: 'g', help: 'Judgment call. About two enemy wards found and tracked over 15 minutes (250 s cooldown, and only when one is nearby), each worth three quarters of clearing a Stealth Ward (30 g).' },
  },
  effects: [
    {
      id: 'sense', label: 'Sense and track a nearby unseen enemy ward (250 s cooldown); from level 11 also reveal it for 10 s', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'visionGold' },
      rationale: 'Vision convention: an enemy Stealth Ward cleared = 30 g (40% of a 75 g Control Ward). The 250 s cooldown allows at most 3.6 senses in the scenario\'s 15 minutes, and it only fires when an untracked ward is near you: about two. A tracked ward still has to be walked to and cleared (the reveal from level 11 helps), so each counts at 75% of a clear: 2 × 30 × 0.75 = 45 g.',
      sourceKeys: ['MeleeItemCalcValue', 'RangedItemCalcValue', 'LevelThreshold', 'RevealDuration'],
    },
  ],
  modelNotes: 'Vision is outside the champion-fight model; this is the vision convention\'s market estimate.',
};

export default model;
