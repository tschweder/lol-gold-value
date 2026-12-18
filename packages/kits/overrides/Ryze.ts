import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Ryze/Realm Warp — team teleport; passively increases Overload's bonus damage against Flux targets.
export default { id: 'Ryze', abilities: { R: { approx: 'Realm Warp is a teleport (plus a passive Overload amplifier): no damage part' } } } satisfies ChampionOverride;
