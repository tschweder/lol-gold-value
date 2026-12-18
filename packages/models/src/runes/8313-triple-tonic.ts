import type { RuneModel } from '../types.ts';

// Triple Tonic (8313) - Inspiration, row 2
//
// Text (data/generated/runes.json):
//   Upon reaching level 3, gain an Elixir of Avarice.
//   Upon reaching level 6, gain an Elixir of Force.
//   Upon reaching level 9, gain an Elixir of Skill.
//
// Bin values:
//   FirstElixirLevel (constant) value: 3
//   SecondElixirLevel (constant) value: 6
//   ThirdElixirLevel (constant) value: 9
//
// End-of-game stats: var1 = Items Gained (other)

const model: RuneModel = {
  runeId: 8313,
  name: 'Triple Tonic',
  reviewedPatch: '16.23.1',
  textHash: '30ad0376162d',
  tunables: {
    forceUptime: { label: 'Elixir of Force: share of the game it is up', default: 0.07, min: 0, max: 0.3, step: 0.01, unit: 'share of time', help: '25 adaptive force for 60 s, once (level 6): one minute of the 15 the scenario counts, about one fight if you drink it before one.' },
    skillPointGold: { label: 'Value of the Elixir of Skill', default: 75, min: 0, max: 300, step: 25, unit: 'g', help: 'Judgment call; see the rationale.' },
  },
  effects: [
    { id: 'avarice', label: 'Level 3: Elixir of Avarice (60 gold when it expires)', grade: 'A', type: 'gold', flat: 60, notes: 'The elixir\'s 5 true damage to minions for 60 s is minion-only and not counted.' },
    {
      id: 'force', label: 'Level 6: Elixir of Force (25 adaptive force for 60 s)', grade: 'B', type: 'stat', stats: {}, adaptiveForce: 25, uptime: { $t: 'forceUptime' },
      sourceKeys: ['SecondElixirLevel'],
    },
    {
      id: 'skill', label: 'Level 9: Elixir of Skill (one skill point)', grade: 'C', type: 'utility', kind: 'other', estimateGold: { $t: 'skillPointGold' },
      rationale: 'One ability rank ahead of your level from level 9 until your abilities are maxed (about level 13 to 16): a rank is worth roughly a twelfth of a level\'s ability scaling and lasts 4 to 7 levels. Comparable to a few hundred gold of stats for a few minutes: counted at 75 g.',
      sourceKeys: ['ThirdElixirLevel'],
    },
  ],
  modelNotes: 'The elixir contents come from the item data (Elixir of Avarice, Force and Skill), not from the rune. All three are consumed by level 9; their value is counted as what they give over the game.',
};

export default model;
