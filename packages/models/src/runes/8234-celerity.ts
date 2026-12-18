import type { RuneModel } from '../types.ts';

// Celerity (8234) - Sorcery, row 2
//
// Text (data/generated/runes.json):
//   All movement bonuses are 7% more effective on you and gain 1% Move Speed.
//
// Bin values:
//   PercentHasteMod (constant) value: 0.07
//   PercentMS (constant) value: 0.01
//
// End-of-game stats: var1 = Extra Distance Travelled (other)

const model: RuneModel = {
  runeId: 8234,
  name: 'Celerity',
  reviewedPatch: '16.23.1',
  textHash: '7fac79491470',
  tunables: {
    celerityBonus: { label: 'Extra move speed from the 7%', default: 4, min: 0, max: 15, step: 0.5, unit: 'move speed', help: '7% of your bonus move speed. Tier-2 boots (45) and about 15 from items and buffs give 60, so about 4. More with move speed items, actives and slows-turned-speed effects.' },
  },
  effects: [
    { id: 'speed', label: '+1% move speed', grade: 'A', type: 'stat', stats: { moveSpeedPercent: 1 }, uptime: 1, sourceKeys: ['PercentMS'] },
    {
      id: 'effectiveness', label: 'All movement bonuses 7% more effective', grade: 'B', type: 'stat',
      stats: { moveSpeedFlat: { $t: 'celerityBonus' } }, uptime: 1,
      notes: 'No field multiplies the holder\'s other move speed bonuses, so the 7% is entered as the flat move speed it adds on a typical sheet (a tunable). In-fight bursts (Stormraider\'s Surge, Shurelya\'s) gain 7% too; that part is left out.',
      sourceKeys: ['PercentHasteMod'],
    },
  ],
};

export default model;
