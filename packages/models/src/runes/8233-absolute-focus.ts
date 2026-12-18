import type { RuneModel } from '../types.ts';

// Absolute Focus (8233) - Sorcery, row 2
//
// Text (data/generated/runes.json):
//   While above 70% health, gain 3–30 (based on level) Adaptive Force.
//
// Bin values:
//   HealthPercent (constant) value: 0.7
//   MinAdaptive (constant) value: 3
//   MaxAdaptive (constant) value: 30
//   AdaptiveForceCalc (calculation) perLevel: [3, 4.588235, 6.176471, …, 30], ratios: [], display: "3–30 (based on level)", source: "bin"
//
// End-of-game stats: var1 = Total time active (minutes) (time); var2 = Total time active (seconds part) (time)

const model: RuneModel = {
  runeId: 8233,
  name: 'Absolute Focus',
  reviewedPatch: '16.23.1',
  textHash: 'e74aec838df4',
  effects: [
    {
      id: 'adaptive', label: '3–30 adaptive force while above 70% health', grade: 'B', type: 'stat', stats: {},
      adaptiveForce: { base: [3, 4.588235, 6.176471, 7.764706, 9.352941, 10.941176, 12.529412, 14.117647, 15.705882, 17.294118, 18.882353, 20.470588, 22.058824, 23.647059, 25.235294, 26.823529, 28.411765, 30] },
      uptime: 1, onlyAboveHolderHealthPercent: 70,
      notes: 'Fight model: the holder\'s health is taken as spread evenly around 50% (the engine\'s shared assumption), so it is active about 30% of a fight for every champion. That understates backline ranged champions who are rarely hit (the earlier melee / ranged uptime split, 0.4 / 0.65, is gone); it is kept for consistency with Last Stand and so the damage calculator applies it at the health the request gives (full health by default).',
      sourceKeys: ['AdaptiveForceCalc', 'MinAdaptive', 'MaxAdaptive', 'HealthPercent'],
    },
  ],
};

export default model;
