import type { RuneModel } from '../types.ts';

// Stormraider's Surge (8230) - Sorcery, keystone, cooldown 20-10 by level s
//
// Text (data/generated/runes.json):
//   Dealing 25% of a champion's maximum health within 3s grants 48% (melee) / 36% (ranged) Move Speed and 50% Slow Resistance for 4s.
//   Cooldown: 20–10s (based on level)
//
// Bin values:
//   SlowResist (constant) value: 0.5
//   Duration (constant) value: 4
//   Window (constant) value: 3
//   MinCooldown (constant) value: 10, modes: {"URF":10}
//   MaxCooldown (constant) value: 20, modes: {"URF":10}
//   RangedEffectiveness (constant) value: 0.75
//   DamageThreshold (constant) value: 0.25
//   HasteMax (constant) value: 0.48
//   CooldownCalc (calculation) perLevel: [20, 19.411765, 18.823529, …, 10], ratios: [], display: "20–10 (based on level)", source: "bin"
//   MoveSpeedCalc (calculation) perLevel: [0.48, 0.48, 0.48, …, 0.48], ratios: [], percent: true, display: "48% (melee) / 36% (ranged)", source: "bin", ranged: {"perLevel":[0.36,0.36,0.36,0.36,0.36,0.36,0.36,0.36,0.36,0.36,0.36,0.36,0.36,0.36,0.36,0.36,0.36,0.36],"ratios":[]}
//
// End-of-game stats: var1 = Total activations (other)

const model: RuneModel = {
  runeId: 8230,
  name: "Stormraider's Surge",
  reviewedPatch: '16.23.1',
  textHash: '73952b8c9a72',
  tunables: {
    surgeUptime: { label: 'Stormraider\'s Surge uptime in a fight', default: 0.3, min: 0, max: 0.6, step: 0.05, unit: 'share of fight', help: 'The burst lasts 4 s: 0.4 of a 10 s fight. Ready in about 85% of fights at the level-11 cooldown (13.5 s; 20 s at level 1, 10 s at 18) and needs 25% of a champion\'s maximum health in 3 s, which most burst users reach: 0.3.' },
  },
  effects: [
    {
      id: 'surge', label: '48% (melee) / 36% (ranged) move speed and 50% slow resist for 4 s after a burst', grade: 'B', type: 'stat',
      stats: { moveSpeedPercent: { base: 48, ranged: 36 }, slowResistPercent: 50 }, uptime: { $t: 'surgeUptime' }, combatOnly: true,
      notes: 'In-fight move speed is priced at half the permanent price (convention). Slow resist is priced at its plain price × uptime (combatOnly only touches move speed). The trigger, dealing 25% of a champion\'s maximum health within 3 s, is in the uptime: the fight model cannot check it.',
      sourceKeys: ['MoveSpeedCalc', 'HasteMax', 'RangedEffectiveness', 'SlowResist', 'Duration', 'DamageThreshold', 'Window', 'CooldownCalc'],
    },
  ],
};

export default model;
