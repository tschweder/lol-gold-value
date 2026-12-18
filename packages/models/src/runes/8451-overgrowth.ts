import type { RuneModel } from '../types.ts';

// Overgrowth (8451) - Resolve, row 3
//
// Text (data/generated/runes.json):
//   Absorb life essence from monsters or enemy minions that die near you, permanently gaining 3 maximum health for every 8.
//   When you've absorbed 120 monsters or enemy minions, gain an additional 3.5% maximum health.
//
// Bin values:
//   {1663f8e7} (constant) value: 0.75
//   Range (constant) value: 1400
//   UnitsPerTier (constant) value: 8
//   {ca029a2b} (constant) value: 2
//   FlatHealthPerTier (constant) value: 3, modes: {"NEXUSBLITZ":5,"ARAM":5,"KINGPORO":5,"{a110bc47}":12}
//   ThresholdUnits (constant) value: 120, modes: {"NEXUSBLITZ":80,"ARAM":80,"KINGPORO":80,"{a110bc47}":40}
//   ThresholdMaxHealthRatio (constant) value: 0.035
//
// End-of-game stats: var1 = Total Bonus Max Health (other)

const model: RuneModel = {
  runeId: 8451,
  name: 'Overgrowth',
  reviewedPatch: '16.23.1',
  textHash: 'c64be6acbaae',
  tunables: {
    unitsAbsorbed: { label: 'Minions and monsters absorbed so far', default: 112, min: 0, max: 400, step: 8, unit: 'units', byStage: { early: 48, mid: 112, late: 200, full: 248 }, help: 'Enemy minions and monsters that died within 1400 units of you before this fight. A laner near every wave absorbs about 8 a minute: 48 at about 6 minutes (early preset), 112 at 14 (mid), 200 at 25 (late), 248 at 31 (full build) - 18 / 42 / 75 / 93 health. A roaming support: about half.' },
    thresholdReached: { label: 'Past 120 units absorbed', default: 0.5, min: 0, max: 1, step: 0.5, unit: '0 to 1', byStage: { early: 0, mid: 0.5, late: 1, full: 1 }, help: 'The extra 3.5% maximum health comes at 120 units, about 15 minutes for a laner: off in the early preset, 0.5 in the mid preset (level 11, right at the threshold), on from the late preset.' },
  },
  effects: [
    {
      id: 'flat-health', label: '3 maximum health for every 8 units absorbed', grade: 'B', type: 'stat',
      // 3 health (FlatHealthPerTier) per 8 units (UnitsPerTier) = 0.375 per unit; × units absorbed
      stats: { health: { base: 0.375, scale: { $t: 'unitsAbsorbed' } } }, uptime: 1,
      notes: 'Continuous approximation of 3 health per full 8 units.',
      sourceKeys: ['FlatHealthPerTier', 'UnitsPerTier', 'Range'],
    },
    {
      id: 'threshold', label: 'At 120 units: +3.5% maximum health', grade: 'B', type: 'statAmp', stat: 'health', percent: 3.5, scope: 'total',
      uptime: { $t: 'thresholdReached' },
      sourceKeys: ['ThresholdUnits', 'ThresholdMaxHealthRatio'],
    },
  ],
  modelNotes: 'Two unnamed bin constants (0.75 and 2) are not in the text and are not used.',
};

export default model;
