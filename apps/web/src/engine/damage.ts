/**
 * The only door to the damage calculator (docs/SPEC-damage.md §2): `engine.damageCalc`.
 */
import type { Engine } from './contract';
import type { DamageCalcRequest, DamageReport } from './damage-contract';

export type * from './damage-contract';

export function damageCalc(engine: Engine, req: DamageCalcRequest): DamageReport {
  return engine.damageCalc(req);
}
