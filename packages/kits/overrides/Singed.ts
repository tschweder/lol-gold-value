import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Singed/Poison Trail (toggle, 13 mana per second, no cooldown), Insanity Potion (25 s of bonus AP / resistances / regeneration).
export default {
  id: 'Singed',
  abilities: { Q: { trusted: true }, R: { approx: 'Insanity Potion is a stat steroid (AP, armor, MR, move speed, regeneration for 25 s): no damage part' } },
} satisfies ChampionOverride;
