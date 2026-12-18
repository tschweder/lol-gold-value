import type { RuneModel } from '../types.ts';

// Taste of Blood (8139) - Domination, row 1, cooldown 20 s
//
// Text (data/generated/runes.json):
//   Heals 16–40 (based on level) (+ 5% AP) (+ 10% bonus AD) Health when you damage an enemy champion.
//   Cooldown: 20s
//
// Bin values:
//   HealAmount (constant) value: 16
//   Cooldown (constant) value: 20, modes: {"NEXUSBLITZ":10,"URF":10,"ARAM":15,"KINGPORO":15}
//   HealAmountMax (constant) value: 40
//   RegenDuration (constant) value: 4
//   ADRatio (constant) value: 0.1
//   APRatio (constant) value: 0.05
//   HealCalc (calculation) perLevel: [16, 17.411765, 18.823529, …, 40], ratios: [{"stat":"ap","coeff":0.05},{"stat":"bonusAd","coeff":0.1}], display: "16–40 (based on level) (+ 5% AP) (+ 10% bonus AD)", source: "bin"
//
// End-of-game stats: var1 = Total Healing (healing)

const model: RuneModel = {
  runeId: 8139,
  name: 'Taste of Blood',
  reviewedPatch: '16.23.1',
  textHash: 'eb1e13d90b36',
  effects: [
    {
      id: 'heal', label: 'Damaging a champion heals 16-40 (+5% AP, +10% bonus AD), every 20 s', grade: 'B', type: 'heal',
      amount: {
        base: [16, 17.411765, 18.823529, 20.235294, 21.647059, 23.058824, 24.470588, 25.882353, 27.294118, 28.705882, 30.117647, 31.529412, 32.941176, 34.352941, 35.764706, 37.176471, 38.588235, 40],
        ratios: [{ stat: 'ap', coeff: 0.05 }, { stat: 'bonusAd', coeff: 0.1 }],
      },
      trigger: { kind: 'afterHits', hits: 1, from: 'attacksOrAbilities', cooldown: 20 },
      notes: 'The heal is given over 4 s (RegenDuration). Only procs inside the fight are counted; in lane it procs on every trade.',
      sourceKeys: ['HealCalc', 'HealAmount', 'HealAmountMax', 'APRatio', 'ADRatio', 'RegenDuration', 'Cooldown'],
    },
  ],
  modelNotes: 'Summoner\'s Rift values; other modes\' cooldowns are not used.',
};

export default model;
