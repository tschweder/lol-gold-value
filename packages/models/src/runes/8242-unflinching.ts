import type { RuneModel } from '../types.ts';

// Unflinching (8242) - Resolve, row 3
//
// Text (data/generated/runes.json):
//   Gain 10 Armor and Magic Resist while crowd controlled and for 2s after.
//
// Bin values:
//   ResistMin (constant) value: 10
//   ResistMax (constant) value: 10
//   Duration (constant) value: 2
//
// End-of-game stats: var1 = Seconds in combat with bonus resistances (time)

const model: RuneModel = {
  runeId: 8242,
  name: 'Unflinching',
  reviewedPatch: '16.23.1',
  textHash: '7203b1b798ef',
  tunables: {
    ccUptime: { label: 'Share of incoming damage while crowd controlled (or 2 s after)', default: 0.4, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'A front-liner hit by about two crowd controls a fight is covered for about 3 s each (the effect plus 2 s), and enemies follow up on crowd control, so a large share of the damage arrives then: 0.4. A back-liner who is rarely crowd controlled: 0.1 to 0.2.' },
  },
  effects: [
    {
      id: 'resists', label: '10 armor and magic resist while crowd controlled and for 2 s after', grade: 'B', type: 'stat',
      stats: { armor: 10, magicResist: 10 }, uptime: { $t: 'ccUptime' },
      sourceKeys: ['ResistMin', 'ResistMax', 'Duration'],
    },
  ],
};

export default model;
