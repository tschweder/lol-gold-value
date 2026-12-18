import type { RuneModel } from '../types.ts';

// Font of Life (8463) - Resolve, row 1, cooldown 20 s
//
// Text (data/generated/runes.json):
//   Impairing the movement of an enemy champion restores 10–50 (based on level) (melee) / 7–35 (ranged) Health to you and the lowest health nearby allied champion.
//   Cooldown: 20s
//
// Bin values:
//   Cooldown (constant) value: 20
//   RangedMod (constant) value: 0.7
//   BaseHeal (calculation) perLevel: [10, 12.352941, 14.705882, …, 50], ratios: [], display: "10–50 (based on level) (melee) / 7–35 (based on level) (ranged)", source: "bin", ranged: {"perLevel":[7,8.647059,10.294117,11.941176,13.588235,15.235294,16.882353,18.529411,20.17647,21.823529,23.470588,25.117647,26.764705,28.411764,30.058823,31.705882,33.352941,34.999999],"ratios":[]}
//
// End-of-game stats: var1 = Total Ally Healing (healing)

const model: RuneModel = {
  runeId: 8463,
  name: 'Font of Life',
  reviewedPatch: '16.23.1',
  textHash: '16beb0e3ddff',
  effects: [
    {
      id: 'heal-self', label: 'Impairing a champion\'s movement: heal 10 to 50 (melee) / 7 to 35 (ranged)', grade: 'B', type: 'heal',
      amount: { base: [10, 12.352941, 14.705882, 17.058824, 19.411765, 21.764706, 24.117647, 26.470588, 28.823529, 31.176471, 33.529412, 35.882353, 38.235294, 40.588235, 42.941176, 45.294118, 47.647059, 50], ranged: [7, 8.647059, 10.294117, 11.941176, 13.588235, 15.235294, 16.882353, 18.529411, 20.17647, 21.823529, 23.470588, 25.117647, 26.764705, 28.411764, 30.058823, 31.705882, 33.352941, 34.999999] },
      trigger: { kind: 'onImmobilize', cooldown: 20 },
      notes: 'Slows also trigger it; the count is the engine\'s archetype estimate of immobilising effects per fight, limited by the 20 s cooldown (about once per fight for anyone with crowd control).',
      sourceKeys: ['BaseHeal', 'RangedMod', 'Cooldown'],
    },
    {
      id: 'heal-ally', label: 'Heal the lowest-health nearby allied champion for the same amount', grade: 'B', type: 'heal', beneficiary: 'oneAlly',
      amount: { base: [10, 12.352941, 14.705882, 17.058824, 19.411765, 21.764706, 24.117647, 26.470588, 28.823529, 31.176471, 33.529412, 35.882353, 38.235294, 40.588235, 42.941176, 45.294118, 47.647059, 50], ranged: [7, 8.647059, 10.294117, 11.941176, 13.588235, 15.235294, 16.882353, 18.529411, 20.17647, 21.823529, 23.470588, 25.117647, 26.764705, 28.411764, 30.058823, 31.705882, 33.352941, 34.999999] },
      trigger: { kind: 'onImmobilize', cooldown: 20 },
      notes: 'The lowest-health ally is almost never at full health, so the heal is counted in full.',
      sourceKeys: ['BaseHeal', 'RangedMod', 'Cooldown'],
    },
  ],
};

export default model;
