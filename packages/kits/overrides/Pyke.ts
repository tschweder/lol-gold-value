import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Pyke/Bone Skewer (stab or hook, same damage), Death From Below (execute threshold scales with level: collapsed to levels 6/11/16).
export default { id: 'Pyke', abilities: { Q: { drop: [1] }, R: { trusted: true, notes: ['execute: the listed value is the health threshold below which the target dies; reset on kill not modelled'] } } } satisfies ChampionOverride;
