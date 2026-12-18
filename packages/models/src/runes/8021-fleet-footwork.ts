import type { RuneModel } from '../types.ts';

// Fleet Footwork (8021) - Precision, keystone
//
// Text (data/generated/runes.json):
//   Attacking and moving builds Energy stacks. At 100 stacks, your next attack is Energized.
//   Energized attacks heal you for 15–160 (based on level) (+ 10% bonus AD) (+ 5% AP) (melee) / 9–96 (based on level) (+ 6% bonus AD) (+ 3% AP) (ranged) Health and grant 20% (melee) / 15% (ranged) Move Speed for 1s.
//   Healing from minions is 15% effective
//
// Bin values:
//   HealBonusADRatio (constant) value: 0.1
//   HealAPRatio (constant) value: 0.05
//   HealBase (constant) value: 15
//   HealMax (constant) value: 160
//   MSBuff (constant) value: 0.2
//   MSDuration (constant) value: 1
//   RangedMSMod (constant) value: 0.75
//   RangedHealMod (constant) value: 0.6
//   MinionHealMod (constant) value: 0.15
//   HealAmount (calculation) perLevel: [15, 21.141176, 27.580882, …, 160], ratios: [{"stat":"bonusAd","coeff":0.1},{"stat":"ap","coeff":0.05}], display: "15–160 (based on level) (+ 10% bonus AD) (+ 5% AP) (melee) / 9–96 (based on level) (+ 6% bonus AD) (+ 3% AP) (ranged)", source: "bin", ranged: {"perLevel":[9,12.684706,16.54853,20.591471,24.81353,29.214707,33.795001,38.554413,43.492943,48.61059,
//   {ad820ad4} (calculation) perLevel: [5, 9.023529, 13.242647, …, 100], ratios: [], display: "5–100 (based on level)", source: "bin"
//   MoveSpeedCalc (calculation) perLevel: [0.2, 0.2, 0.2, …, 0.2], ratios: [], percent: true, display: "20% (melee) / 15% (ranged)", source: "bin", ranged: {"perLevel":[0.15,0.15,0.15,0.15,0.15,0.15,0.15,0.15,0.15,0.15,0.15,0.15,0.15,0.15,0.15,0.15,0.15,0.15],"ratios":[]}
//
// End-of-game stats: var1 = Total Healing (healing)

const model: RuneModel = {
  runeId: 8021,
  name: 'Fleet Footwork',
  reviewedPatch: '16.23.1',
  textHash: 'd842e4769170',
  tunables: {
    healUsed: { label: 'Share of the Fleet heals that is not overheal', default: 0.7, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The first Energized attack of a fight is usually charged before it starts and lands while you are still near full health; later procs heal damage you have taken. 0.7 = the first of about two procs per fight is half wasted.' },
    speedUptime: { label: 'Share of the fight with the 20% / 15% move speed', default: 0.2, min: 0, max: 0.5, step: 0.05, unit: 'share of fight', help: 'Each Energized attack grants the speed for 1 s; about two procs in a 10 s fight = 0.2.' },
  },
  effects: [
    {
      id: 'heal', label: 'Energized attack heals 15-160 (+10% bonus AD, +5% AP) (melee) / 9-96 (+6% bonus AD, +3% AP) (ranged)', grade: 'B', type: 'heal',
      amount: {
        base: [15, 21.141176, 27.580882, 34.319118, 41.355882, 48.691176, 56.325, 64.257353, 72.488235, 81.017647, 89.845588, 98.972059, 108.397059, 118.120588, 128.142647, 138.463235, 149.082353, 160],
        ranged: [9, 12.684706, 16.54853, 20.591471, 24.81353, 29.214707, 33.795001, 38.554413, 43.492943, 48.61059, 53.907355, 59.383238, 65.038238, 70.872356, 76.885591, 83.077944, 89.449415, 96.000004],
        ratios: [{ stat: 'bonusAd', coeff: 0.1, rangedCoeff: 0.06 }, { stat: 'ap', coeff: 0.05, rangedCoeff: 0.03 }],
      },
      trigger: { kind: 'energized' },
      effectiveness: { $t: 'healUsed' },
      notes: 'The level curve follows the champion stat-growth shape (the game files and the wiki agree); copied per level. Energized charges from attacks and movement.',
      sourceKeys: ['HealAmount', 'HealBase', 'HealMax', 'HealBonusADRatio', 'HealAPRatio', 'RangedHealMod'],
    },
    {
      id: 'move-speed', label: '20% (melee) / 15% (ranged) move speed for 1 s', grade: 'B', type: 'stat',
      stats: { moveSpeedPercent: { base: 20, ranged: 15 } }, uptime: { $t: 'speedUptime' }, combatOnly: true,
      sourceKeys: ['MoveSpeedCalc', 'MSBuff', 'MSDuration', 'RangedMSMod'],
    },
    { id: 'minions', label: 'Healing from minions is 15% effective', grade: 'C', type: 'ignored', reason: 'Minion-only: the champion-fight model has no minions. (Lane sustain from procs on minions is outside the model.)' },
  ],
  modelNotes: 'The game files carry a second 5-100 level curve ({ad820ad4}) that the tooltip does not use; not modelled.',
};

export default model;
