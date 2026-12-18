import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Wukong/Cyclone — can be cast a second time within 8 s (total up to x2).
export default { id: 'MonkeyKing', abilities: { R: { mix: [{ of: [[0, 1.5]], hitShare: 0.8 }], notes: ['first spin plus half of the second cast'] } } } satisfies ChampionOverride;
