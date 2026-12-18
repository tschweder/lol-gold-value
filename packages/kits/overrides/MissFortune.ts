import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Miss Fortune/Make It Rain (2 s zone; total as listed), Bullet Time (12/14/16 waves: "Maximum Total Physical Damage").
export default {
  id: 'MissFortune',
  abilities: {
    Q: { patch: { 0: { canCrit: true } }, notes: ['first hit only; the bounce needs a second target'] },
    E: { drop: [0], patch: { 1: { hitShare: 0.6 } } },
    R: { drop: [0], patch: { 1: { hitShare: 0.5, canCrit: true } }, notes: ['half of the waves landed'] },
  },
} satisfies ChampionOverride;
