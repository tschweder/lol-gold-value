import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Nocturne/Paranoia — dashes to one champion (range 2500-4000, not map-wide).
export default { id: 'Nocturne', abilities: { R: { targeting: 'single', trusted: true } } } satisfies ChampionOverride;
