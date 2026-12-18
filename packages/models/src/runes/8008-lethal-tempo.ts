import type { RuneModel } from '../types.ts';

// Lethal Tempo (8008) - Precision, keystone
//
// Text (data/generated/runes.json):
//   Attacking an enemy champion grants you 6% (melee) / 4.8% (ranged) Attack Speed for 6 seconds, up to 6. At max stacks, deal 9–30 (based on level) x (1 + bonus attack speed) (melee) / 6–20.01 (based on level) x (1 + bonus attack speed) (ranged) bonus adaptive damage On-Attack.
//
// Bin values:
//   Duration (constant) value: 6
//   MaxStacks (constant) value: 6
//   TTASPerStackMelee (constant) value: 0.06
//   PerfectlyTimedForgivance (constant) value: 0.25
//   TTASPerStackRanged (constant) value: 0.04
//   TTMinNoteDamageMelee (constant) value: 9
//   TTMaxNoteDamageMelee (constant) value: 30
//   TTMinNoteDamageRanged (constant) value: 6
//   TTMaxNoteDamageRanged (constant) value: 24
//   NoteDamage (calculation) perLevel: [9, 10.235294, 11.470588, …, 30], ratios: [{"stat":"bonusAttackSpeed","coeff":[9,10.235294,11.470588,12.705882,13.941176,15.176471,16.411765,17.647059,18.882353,20.117647,21.352941,22.588235,23.823529,25.058824,26.294118,27.529412,28.764706,30]}], display: "9–30 (based on level) x (1 + bonus attack speed) (melee) / 6–20.01 (based on level) x (1 + bonus attac
//   ASPerStack (calculation) perLevel: [0.06, 0.06, 0.06, …, 0.06], ratios: [], percent: true, display: "6% (melee) / 4.8% (ranged)", source: "bin", ranged: {"perLevel":[0.048,0.048,0.048,0.048,0.048,0.048,0.048,0.048,0.048,0.048,0.048,0.048,0.048,0.048,0.048,0.048,0.048,0.048],"ratios":[]}
//
// End-of-game stats: var1 = Max Attack Speed Uptime (minutes?) (other); var2 = Damage Dealt (damage)

const model: RuneModel = {
  runeId: 8008,
  name: 'Lethal Tempo',
  reviewedPatch: '16.23.1',
  textHash: '7dbace6e58e7',
  tunables: {
    boltScale: { label: 'Bolt multiplier: 1 + your bonus attack speed at full stacks', default: 1.8, byStage: { early: 1.5, mid: 1.8, late: 2.2, full: 2.4 }, min: 1, max: 3.5, step: 0.05, unit: '×', help: 'The bolt\'s damage is the level value × (1 + your bonus attack speed), counting items, levels and Lethal Tempo\'s own 29% (ranged) / 36% (melee) at full stacks. Mid game 1.8 (a marksman ~2.0: about 50% from items, 20% from levels; a fighter ~1.75); early 1.5; late 2.2; full build 2.4.' },
  },
  effects: [
    {
      id: 'attack-speed', label: '6% (melee) / 4.8% (ranged) attack speed per stack, up to 6', grade: 'B', type: 'stat',
      stats: { attackSpeedPercent: { base: 6, ranged: 4.8 } }, uptime: 1,
      stacks: { max: 6, ramp: { stacks: 6, hitsPerStack: 1, hits: 'attacks' } },
      notes: 'One stack per attack on a champion, each lasting 6 s. The average stacks over the fight follow your attack count before the rune (the extra attacks it causes do not raise its own stacks: a small undercount).',
      sourceKeys: ['ASPerStack', 'TTASPerStackMelee', 'TTASPerStackRanged', 'MaxStacks', 'Duration'],
    },
    {
      id: 'bolt', label: 'At full stacks: 9-30 (melee) / 6-20 (ranged) × (1 + bonus attack speed) adaptive damage on attack', grade: 'B', type: 'damage', damageType: 'adaptive',
      amount: {
        base: [9, 10.235294, 11.470588, 12.705882, 13.941176, 15.176471, 16.411765, 17.647059, 18.882353, 20.117647, 21.352941, 22.588235, 23.823529, 25.058824, 26.294118, 27.529412, 28.764706, 30],
        ranged: [6.003, 6.826941, 7.650882, 8.474823, 9.298765, 10.122706, 10.946647, 11.770588, 12.594529, 13.418471, 14.242412, 15.066353, 15.890294, 16.714235, 17.538176, 18.362118, 19.186059, 20.01],
        scale: { $t: 'boltScale' },
      },
      trigger: { kind: 'atFullStacks', ramp: { stacks: 6, hitsPerStack: 1, hits: 'attacks' }, on: 'attacks' },
      notes: 'Every attack once the 6 stacks are full (the attacks that build the stacks do not count). The game multiplies the level value by (1 + bonus attack speed); the schema cannot multiply a level curve by a stat, so that factor is the tunable. Ranged values follow the calculation (6 → 20), not the unused tooltip constants 6 → 24 (RESEARCH §5).',
      sourceKeys: ['NoteDamage', 'TTMinNoteDamageMelee', 'TTMaxNoteDamageMelee', 'TTMinNoteDamageRanged', 'TTMaxNoteDamageRanged', 'MaxStacks'],
    },
  ],
  modelNotes: 'PerfectlyTimedForgivance (0.25 s of grace on the 6 s stack timer) is not modelled. The end-of-game vars of this rune are unverified (RESEARCH §6), so the match analysis uses this estimate.',
};

export default model;
