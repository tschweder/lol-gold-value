import type { RuneModel } from '../types.ts';

// Cheap Shot (8126) - Domination, row 1, cooldown 4 s
//
// Text (data/generated/runes.json):
//   Damaging champions with impaired movement or actions deals 10–45 (based on level) bonus true damage.
//   Cooldown: 4s
//   Activates on damage occurring after the impairment.
//
// Bin values:
//   DamageIncMin (constant) value: 10
//   DamageIncMax (constant) value: 45
//   Cooldown (constant) value: 4
//   DamageCalc (calculation) perLevel: [10, 12.058824, 14.117647, …, 45], ratios: [], display: "10–45 (based on level)", source: "bin"
//
// End-of-game stats: var1 = Total damage (damage)

const model: RuneModel = {
  runeId: 8126,
  name: 'Cheap Shot',
  reviewedPatch: '16.23.1',
  textHash: '6d2b61ad2ae0',
  tunables: {
    procsPerFight: { label: 'Cheap Shot procs per fight', default: 1.5, min: 0, max: 2.9, step: 0.1, unit: 'procs', help: 'Damage on a champion who is slowed, rooted, stunned or otherwise impaired (by you or an ally), at most once per 4 s: up to about 2.9 in a 10 s fight. 1.5 = a champion with one slow or stun per fight plus an ally\'s; 0.5 without any impairment in the kit.' },
  },
  effects: [
    {
      id: 'proc', label: '10-45 true damage on impaired champions (4 s cooldown)', grade: 'B', type: 'damage', damageType: 'true',
      amount: { base: [10, 12.058824, 14.117647, 16.176471, 18.235294, 20.294118, 22.352941, 24.411765, 26.470588, 28.529412, 30.588235, 32.647059, 34.705882, 36.764706, 38.823529, 40.882353, 42.941176, 45] },
      trigger: { kind: 'oncePerFight', times: { $t: 'procsPerFight' } },
      notes: 'The kit data has no crowd-control flags, so how often your target is impaired is a tunable. Only damage after the impairment starts counts (the impairing hit itself does not), which the tunable includes.',
      sourceKeys: ['DamageCalc', 'DamageIncMin', 'DamageIncMax', 'Cooldown'],
    },
  ],
};

export default model;
