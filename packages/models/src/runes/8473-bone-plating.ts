import type { RuneModel } from '../types.ts';

// Bone Plating (8473) - Resolve, row 2, cooldown 55 s
//
// Text (data/generated/runes.json):
//   After taking damage from an enemy champion, the next 3 spells or attacks you receive from them deal 30–60 (based on level) less damage.
//   Duration: 1.5s
//   Cooldown: 55s
//
// Bin values:
//   BlockBase (constant) value: 30
//   BlockMax (constant) value: 60
//   BlockCount (constant) value: 3
//   BlockDuration (constant) value: 1.5
//   Cooldown (constant) value: 55, modes: {"ARAM":40}
//   BlockCalc (calculation) perLevel: [30, 31.764706, 33.529412, …, 60], ratios: [], display: "30–60 (based on level)", source: "bin"
//
// End-of-game stats: var1 = Total Damage Blocked (mitigated)

const model: RuneModel = {
  runeId: 8473,
  name: 'Bone Plating',
  reviewedPatch: '16.23.1',
  textHash: '983b9d6b126c',
  tunables: {
    blockedHitShare: { label: 'Blocked hits as a share of hits taken', default: 0.1, min: 0, max: 0.3, step: 0.01, unit: 'share of hits', help: 'Up to 3 hits are blocked per proc, once per 55 s: ready in about 62% of fights. About 80% of the 3 hits land within the 1.5 s window, so about 1.5 blocked hits per fight out of the 15 hits the fight model counts: 0.1.' },
  },
  effects: [
    {
      id: 'block', label: 'Next 3 spells or attacks from that champion deal 30 to 60 less damage', grade: 'B', type: 'damageReduction',
      flatPerHit: { base: [30, 31.764706, 33.529412, 35.294118, 37.058824, 38.823529, 40.588235, 42.352941, 44.117647, 45.882353, 47.647059, 49.411765, 51.176471, 52.941176, 54.705882, 56.470588, 58.235294, 60] }, appliesTo: 'all', uptime: { $t: 'blockedHitShare' },
      notes: 'The block is per hit and the fight model counts 1.5 hits a second; the uptime is the share of those hits that are blocked (BlockCount 3, Cooldown 55, BlockDuration 1.5).',
      sourceKeys: ['BlockCalc', 'BlockBase', 'BlockMax', 'BlockCount', 'BlockDuration', 'Cooldown'],
    },
  ],
};

export default model;
