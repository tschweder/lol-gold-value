import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: Dark Matter has no Cooldown field; bin data value BaseCooldown = 8 s (wiki: 8 s, -10% per 50 Phenomenal Evil stacks).
export default {
  id: 'Veigar',
  abilities: { W: { cooldown: [8, 8, 8, 8, 8], trusted: true, notes: ['cooldown from bin data value BaseCooldown (shortens with passive stacks)'] }, R: { trusted: true } },
  notes: ['Phenomenal Evil (permanent AP stacking) is game state and not modelled'],
} satisfies ChampionOverride;
