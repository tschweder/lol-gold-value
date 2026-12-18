import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Pantheon/Comet Spear (tap or hurl: same base damage; +130% below 20% health), Shield Vault (the three-strike
// attack only with 5 Mortal Will stacks), Aegis Assault (channel + slam), Grand Starfall (centre damage; edge 50%).
export default {
  id: 'Pantheon',
  abilities: {
    Q: { mix: [{ of: [[0, 1]] }], notes: ['base thrust / hurl damage; execute bonus and Mortal Will empowerment not counted'] },
    W: { drop: [1] },
    E: { patch: { 0: { hitShare: 0.7 } } },
    R: { drop: [0], patch: { 1: { hitShare: 0.6 } } },
  },
} satisfies ChampionOverride;
