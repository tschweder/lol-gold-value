// @lolgv/engine - public entry point (SPEC §8). Pure TypeScript, zero dependencies, browser-safe.

export { createEngine, LIMIT_LABELS } from './engine.ts';
export type { EngineDebug } from './engine.ts';

export { STAT_KEYS, STAT_LABELS, isStatKey } from './stat-keys.ts';
export type { StatKey, Channel, StatBag } from './stat-keys.ts';

export type { RatioStat, Ratio, EffectPart, AbilityKit, ChampionKit, Archetype, AbilitySlot, BuildStyle } from './kit-types.ts';

export { EFFECT_TYPES, TODO_REASON_PREFIX } from './model-types.ts';
export type {
  Num, Tunable, Amount, Trigger, EffectBase, EffectBody, Effect, EffectType, PassiveModel, ItemModel,
  PenetrationKind, UtilityKind, TargetHealthStat, ReferenceUsersHint, Requires, BasicNum, Ramp, Stage,
} from './model-types.ts';

export type {
  Scenario, StatValue, StatValueTable, StatValuesFile, ItemClass, ItemPassiveRecord, ItemLimit, ItemRecord, ItemsFile,
  AppData, EvalContext, Step, StatLine, EffectValuation, ItemValuation, BuildValuation, StatFitEntry, ChampionProfile,
  RankedItem, Engine,
} from './types.ts';

export { CONSTANTS, ELASTICITY_STEP } from './constants.ts';
export { LOADOUT_TEMPLATES, BUILD_STYLE_TEMPLATES, DEFAULT_OFFENSE_SHARE, defaultOffenseShare, offenseShareBasis, loadoutVariant, loadoutBag, templateFor } from './loadout.ts';
export type { LoadoutVariant, LoadoutTemplate } from './loadout.ts';
export { rotate, abilityRanks, maxOrder, bestSkillOrder, mitigationMultiplier, effectiveResistance, resistanceMultiplier, partHits, variantWeights, partAmount, allocateCasts, castsInFight, availabilityOf } from './rotation.ts';
export type { RotationResult, Mods, Component, AbilityUse, CastOption, Allocation } from './rotation.ts';
export { derive, growthFactor, baseAt, statSheet, statCaps, CAPPED_STATS, holderHealthPercent } from './stats.ts';
export type { CappedStat } from './stats.ts';
export type { Derived } from './stats.ts';
export { evaluateEffect, resolveAmount, resolveNum, resolveDamageType, triggerCount, cooldownCount, healthWindowShare, kitHasAllyHealOrShield, unmetRequirement, rampShare,
  stageOf, tunableDefault, holderWindowShare, kitHasImmobilize, kitHasSelfShield, kitHasDash, abilityImmobilizes, rampRates, fullStackHits } from './effects.ts';
export type { EvalPoint, EffectResult } from './effects.ts';

export type { DummyTarget, DamageCalcRequest, DamageLine, AbilityDamage, DamageReport, ComboStep, ComboToken } from './damage.ts';
export { buildDamageReport, SIM_TICK } from './damage.ts';
export type { FightSimRequest, FightSimEvent, FightSimResult, FightSessionRequest, PlayerAction, ActionResult, FightSessionState, FightSession } from './sim-types.ts';
export { SIM_CAST_TIME_BASIC, SIM_CAST_TIME_ULTIMATE, SIM_EVENT_CAP, SIM_SERIES_STEP } from './sim.ts';
export type * from './match-types.ts';
export { runePageProblems, runePageFromPerks } from './rune-types.ts';
export type { RuneRecord, RuneTree, RuneData, RunePage, RunePageSpec, RuneModel, RunePages, RuneEndOfGameStat, RuneTreeName, RiotPerks } from './rune-types.ts';
export { replayInventory } from './match.ts';
