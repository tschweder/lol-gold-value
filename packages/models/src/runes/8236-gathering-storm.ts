import type { RuneModel } from '../types.ts';

// Gathering Storm (8236) - Sorcery, row 3
//
// Text (data/generated/runes.json):
//   Every 10 min gain AP or AD, adaptive.
//   10 min: + 8 AP or 5 AD
//   20 min: + 24 AP or 14 AD
//   30 min: + 48 AP or 29 AD
//   40 min: + 80 AP or 48 AD
//   50 min: + 120 AP or 72 AD
//   60 min: + 168 AP or 101 AD
//   etc...
//
// Bin values:
//   UpdateAfterMinutes (constant) value: 10, modes: {"NEXUSBLITZ":4.5,"URF":6,"ARAM":6,"KINGPORO":6,"SWIFTPLAY":7,"{a110bc47}":4,"Ruby":4,"RUBY_TRIAL_1":4,"RUBY_TRIAL_2":4,"RUBY_TRIAL_3":4}
//   AdaptiveAP (constant) value: 8
//   AdaptiveAD (constant) value: 6
//   {c5d14564} (constant) value: 8
//
// End-of-game stats: var1 = Total Bonus AD/AP (other)

const model: RuneModel = {
  runeId: 8236,
  name: 'Gathering Storm',
  reviewedPatch: '16.23.1',
  textHash: '263600a4191a',
  tunables: {
    stormPace: { label: 'Gathering Storm compared with the typical game time', default: 1, min: 0, max: 3, step: 0.1, unit: '×', help: 'The bonus by level assumes a solo laner\'s usual game time per level (level 6 ≈ 7 min, 11 ≈ 14 min, 16 ≈ 26 min, 18 ≈ 33 min): 0 AP before 10 min, 8 from 10, 24 from 20, 48 from 30. Raise it if your games run longer than your level suggests (supports, junglers behind in levels): 3 = the 20-minute step at level 11.' },
  },
  effects: [
    {
      id: 'adaptive', label: 'Adaptive force every 10 minutes: 8, 24, 48, 80 … AP (AD = 0.6 ×)', grade: 'B', type: 'stat', stats: {},
      adaptiveForce: { base: [0, 0, 0, 0, 0, 0, 0, 0, 8, 8, 8, 8, 8, 24, 24, 24, 24, 48], scale: { $t: 'stormPace' } },
      uptime: 1,
      notes: 'The amount grows with game time, which the scenario does not carry, so it follows the holder\'s level through a judged level-to-minute table (help). 4 × m × (m − 1) ability power with m = 1 + one per 10 minutes, as on the wiki and in the tooltip\'s table. The bin\'s AdaptiveAD constant (6) does not match the tooltip\'s "8 AP or 5 AD" ratio: the adaptive-force conversion (AD = 0.6 × AP) is used instead.',
      sourceKeys: ['AdaptiveAP', 'AdaptiveAD', 'UpdateAfterMinutes'],
    },
  ],
};

export default model;
