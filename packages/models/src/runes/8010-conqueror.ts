import type { RuneModel } from '../types.ts';

// Conqueror (8010) - Precision, keystone
//
// Text (data/generated/runes.json):
//   Basic attacks or spells that deal damage to an enemy champion grant 2 stacks of Conqueror for 5s, gaining 1.8–4 (based on level) Adaptive Force per stack. Stacks up to 12 times. Ranged champions gain only 1 stack per basic attack.
//   When fully stacked, heal for 8% of the damage you deal to champions (5% for ranged champions).
//
// Bin values:
//   MinAdaptivePerStack (constant) value: 1.8
//   MaxAdaptivePerStack (constant) value: 4
//   MaxStacks (constant) value: 12
//   BuffDuration (constant) value: 5
//   TimeUntilNextStackFromSameSpell (constant) value: 4
//   HealingPercent (constant) value: 0.08
//   RangedHealingPercent (constant) value: 0.05
//   AdaptivePerStackByLevel (calculation) perLevel: [1.8, 1.929412, 2.058824, …, 4], ratios: [], display: "1.8–4 (based on level)", source: "derived-linear"
//
// End-of-game stats: var1 = Total healing (healing)

const model: RuneModel = {
  runeId: 8010,
  name: 'Conqueror',
  reviewedPatch: '16.23.1',
  textHash: 'f08aa0a3ece1',
  effects: [
    {
      id: 'adaptive-melee', label: '1.8-4 adaptive force per stack, 2 stacks per attack or ability (melee), up to 12', grade: 'B', type: 'stat',
      stats: {}, adaptiveForce: { base: [1.8, 1.929412, 2.058824, 2.188235, 2.317647, 2.447059, 2.576471, 2.705882, 2.835294, 2.964706, 3.094118, 3.223529, 3.352941, 3.482353, 3.611765, 3.741176, 3.870588, 4] },
      uptime: 1, stacks: { max: 12, ramp: { stacks: 12, hitsPerStack: 0.5, hits: 'attacksOrAbilities' } },
      requires: { attackType: 'melee' },
      notes: 'Ability power, or 0.6 attack damage per point, whichever you have more of. The 1.8-4 curve is linear by level (MinAdaptivePerStack / MaxAdaptivePerStack; the wiki writes the same line). Stacks last 5 s; a damage-over-time ability stacks once per cast (the same spell cannot stack again for 4 s).',
      sourceKeys: ['AdaptivePerStackByLevel', 'MinAdaptivePerStack', 'MaxAdaptivePerStack', 'MaxStacks', 'BuffDuration', 'TimeUntilNextStackFromSameSpell'],
    },
    {
      id: 'adaptive-ranged', label: '1.8-4 adaptive force per stack, 1 stack per attack and 2 per ability (ranged), up to 12', grade: 'B', type: 'stat',
      stats: {}, adaptiveForce: { base: [1.8, 1.929412, 2.058824, 2.188235, 2.317647, 2.447059, 2.576471, 2.705882, 2.835294, 2.964706, 3.094118, 3.223529, 3.352941, 3.482353, 3.611765, 3.741176, 3.870588, 4] },
      uptime: 1, stacks: { max: 12, ramp: { stacks: 12, perAttack: 1, perAbility: 2, hits: 'attacksOrAbilities' } },
      requires: { attackType: 'ranged' },
      notes: 'Ranged champions get 1 stack per basic attack and 2 per damaging ability.',
      sourceKeys: ['AdaptivePerStackByLevel', 'MaxStacks'],
    },
    {
      id: 'heal-melee', label: 'At full stacks: heal 8% of damage dealt to champions (melee)', grade: 'B', type: 'heal',
      amount: {}, percentOfDamageDealt: 8,
      trigger: { kind: 'atFullStacks', ramp: { stacks: 12, hitsPerStack: 0.5, hits: 'attacksOrAbilities' }, on: 'attacksOrAbilities' },
      requires: { attackType: 'melee' },
      notes: 'Only the damage dealt once the 12 stacks are full (the sixth attack or ability on), with the same stack ramp as the adaptive force.',
      sourceKeys: ['HealingPercent', 'MaxStacks'],
    },
    {
      id: 'heal-ranged', label: 'At full stacks: heal 5% of damage dealt to champions (ranged)', grade: 'B', type: 'heal',
      amount: {}, percentOfDamageDealt: 5,
      trigger: { kind: 'atFullStacks', ramp: { stacks: 12, perAttack: 1, perAbility: 2, hits: 'attacksOrAbilities' }, on: 'attacksOrAbilities' },
      requires: { attackType: 'ranged' },
      notes: 'Only the damage dealt once the 12 stacks are full, with the ranged stack rates (1 per attack, 2 per ability).',
      sourceKeys: ['RangedHealingPercent', 'MaxStacks'],
    },
  ],
  modelNotes: 'The damage calculator stacks Conqueror hit by hit in the combo.',
};

export default model;
