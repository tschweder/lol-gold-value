import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: Battle Dance has no Cooldown field (0 in the bin and Data Dragon); its real cooldown is the bin data value
// RakanE "Cooldown" = 20/18/16/14/12 (wiki agrees). It can be recast once for a second shield.
export default {
  id: 'Rakan',
  abilities: { E: { mix: [{ of: [[0, 1.5]] }], cooldown: [20, 18, 16, 14, 12], notes: ['cooldown from bin data value "Cooldown"; second cast counted on half of the uses'] } },
} satisfies ChampionOverride;
