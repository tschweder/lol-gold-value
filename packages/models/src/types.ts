// ItemModel types (SPEC §7), re-exported from the engine so model files have one short import:
//   import type { ItemModel } from '../types.ts';
export type {
  Num, Tunable, Amount, Trigger, EffectBase, EffectBody, Effect, EffectType, PassiveModel, ItemModel,
  PenetrationKind, UtilityKind, TargetHealthStat, ReferenceUsersHint, Requires,
} from '../../engine/src/model-types.ts';
export type { RuneModel } from '../../engine/src/rune-types.ts';
export type { StatKey } from '../../engine/src/stat-keys.ts';
export type { RatioStat } from '../../engine/src/kit-types.ts';
