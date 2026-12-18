/**
 * Adapter for the engine's timed fight simulation (docs/SPEC-dps.md §1). The types are the engine's
 * (packages/engine/src/sim-types.ts); `simulateFight` returns null only for an engine without the method.
 */
import type { Engine, FightSimRequest, FightSimResult } from '@lolgv/engine';

export type { FightSimRequest, FightSimEvent, FightSimResult } from '@lolgv/engine';
export type FightMode = FightSimRequest['mode'];
export type PriorityToken = NonNullable<FightSimRequest['priority']>[number];

export const fightAvailable = (engine: Engine): boolean => typeof (engine as Partial<Engine>).simulateFight === 'function';

export function simulateFight(engine: Engine, req: FightSimRequest): FightSimResult | null {
  return fightAvailable(engine) ? engine.simulateFight(req) : null;
}
