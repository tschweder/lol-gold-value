import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Zoe/Spell Thief (bolts only after picking up / casting a summoner spell or item active), Sleepy Trouble Bubble (true damage
// bonus equal to the next hit on a sleeping target, capped), Portal Jump (cooldown 11/8/5 s, no damage).
export default {
  id: 'Zoe',
  abilities: {
    W: { parts: [], notes: ['situational bolts not counted'] },
    E: { mix: [{ of: [[0, 1]] }, { of: [[1, 1]], hitShare: 0.5 }] },
  },
} satisfies ChampionOverride;
