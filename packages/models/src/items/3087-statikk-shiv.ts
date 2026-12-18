import type { ItemModel } from '../types.ts';

// Statikk Shiv (3087) - legendary, 3000 g
// Stats: attackDamage 45, abilityPower 45, attackSpeedPercent 30, moveSpeedPercent 4
//
// Passive texts and bin values (data/research/sr-items.json):
//   3087#0 Electrospark: Your Energized Attacks fire chain lightning, dealing 60 magic damage to up to 4-7 (lvl 1-18) targets, increased to 90 magic damage against Minions and Monsters. Applies On-Hit effects to secondary bounce targets.
//       ChainDamage (constant) value: 60
//       BounceCount (calculation) flat: byLevel[4,4,4,4,4,5,5,5,5,6,6,6,6,7,7,7,7,7]
//       NonChampChainDamage (constant) value: 90
//   3087#1 Electroshock: Basic Attacks grant 9 extra Energized stacks.
//       BonusEnergizedStacks (constant) value: 9
//   hidden values: {"BounceDelay":0,"BounceRange":500}

const model: ItemModel = {
  itemId: 3087,
  name: 'Statikk Shiv',
  reviewedPatch: '16.23.1',
  textHash: '45bce4040d10',
  passives: [
    {
      ref: '3087#0', name: 'Electrospark', kind: 'passive',
      effects: [
        {
          id: 'chain', label: 'Energized attack: 60 magic damage chain lightning', grade: 'B', type: 'damage', damageType: 'magic', aoe: true,
          amount: { base: 60 },
          // Electroshock (the second passive) adds 9 stacks per attack: 15 instead of 6
          trigger: { kind: 'energized', extraStacksPerAttack: 9 },
          notes: 'The chain can hit 4 to 7 targets; against champions the scenario\'s "enemies hit by area effects" is used. The 90 damage against minions and monsters is ignored.',
          sourceKeys: ['ChainDamage', 'BounceCount', 'BonusEnergizedStacks'],
        },
      ],
    },
    {
      ref: '3087#1', name: 'Electroshock', kind: 'passive',
      effects: [
        { id: 'stacks', label: 'Faster Energized charging', grade: 'B', type: 'ignored', reason: 'Counted inside Electrospark: its trigger charges with 15 stacks per attack instead of 6.' },
      ],
    },
  ],
};

export default model;
