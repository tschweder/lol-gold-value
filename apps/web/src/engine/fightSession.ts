/**
 * Adapter for the engine's interactive fight session (docs/SPEC-dummy-play.md §1): the player casts Q/W/E/R and
 * attacks; the engine applies the same step logic as `simulateFight`. Types are the engine's
 * (packages/engine/src/sim-types.ts); `createFightSession` returns null only for an engine without the method.
 */
import type { Engine, FightSession, FightSessionRequest } from '@lolgv/engine';

export type { FightSessionRequest, PlayerAction, ActionResult, FightSessionState, FightSession } from '@lolgv/engine';
export type SessionAbility = import('@lolgv/engine').FightSessionState['abilities']['Q'];

export const fightSessionAvailable = (engine: Engine): boolean => typeof (engine as Partial<Engine>).createFightSession === 'function';

export function createFightSession(engine: Engine, req: FightSessionRequest): FightSession | null {
  return fightSessionAvailable(engine) ? engine.createFightSession(req) : null;
}
