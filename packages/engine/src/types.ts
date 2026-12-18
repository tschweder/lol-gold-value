// SPEC §5 (scenario), §8 (engine API) and the pipeline's ItemRecord.

import type { DamageCalcRequest, DamageReport } from './damage.ts';
import type { FightSession, FightSessionRequest, FightSimRequest, FightSimResult } from './sim-types.ts';
import type { AnalyzeMatchInput, AnalyzeMatchOptions, MatchAnalysis } from './match-types.ts';
import type { StatKey, Channel } from './stat-keys.ts';
import type { ChampionKit } from './kit-types.ts';
import type { Effect, ItemModel } from './model-types.ts';
import type { RuneData, RuneModel, RunePage, RunePages, RunePageSpec } from './rune-types.ts';

// ---------------------------------------------------------------- scenario (SPEC §5)

export interface Scenario {
  id: string; label: string;
  level: number;                 // 1..18, holder level; ability ranks follow a standard skill order
  fightDuration: number;         // seconds of sustained combat, default 10
  fightInterval: number;         // seconds between fights, default 90 (drives ultimate availability)
  minutesHeld: number;           // how long the item is owned (stacking, gold income), default 15
  target: { maxHealth: number; armor: number; magicResist: number; avgHealthPercent: number /* default 50 */ };
  targetsHit: number;            // average enemies hit by AoE, default 1.5
  alliesAffected: number;        // allies in aura / buff range, default 2
  incoming: { physical: number; magic: number; true: number };  // shares, sum 1
  /** ADDITIVE (rune round 2): the game stage the scenario stands for (Tunable.byStage); presets: the id's prefix. */
  stage?: 'early' | 'mid' | 'late' | 'full';
  /** ADDITIVE (rune round 2): the holder's average health in a fight, % (holder-health conditions and ratios); default
   *  CONSTANTS.HOLDER_AVG_HEALTH_PERCENT, health spread evenly around it like the target's. */
  holderAvgHealthPercent?: number;
  /** ADDITIVE (rune round 2): the holder's exact health, % (the damage calculator): holder-health conditions are all or nothing. */
  holderHealthPercent?: number;
  baselineGold: number;          // standard-loadout budget for the level (see 6.1)
}

// ---------------------------------------------------------------- stat prices (SPEC §3)

export interface StatValue {
  /** Gold per point. For `pricing: 'model-*'` and 'gold-income' stats the number stored in the file is the engine's
   *  value at the default scenario (display only); the engine recomputes it for the scenario at hand. */
  goldPerPoint: number;
  source: 'wiki-anchor' | 'derived';
  derivation: string;
  channel: Channel;
  label: string;
  unit: string;
  /** Wiki `Module:Gold value/data` key, when the price is a wiki anchor. */
  wikiKey?: string;
  /** Exact re-derived value from current item costs (differs from goldPerPoint where the wiki hand-rounds). */
  rederived?: number;
  /** How a stat without a fixed price is valued:
   *  'model-offense' / 'model-defense' = reference elasticity x exchange rate (SPEC §6.3);
   *  'gold-income' = gold earned over scenario.minutesHeld; 'none' = not valued. */
  pricing?: 'fixed' | 'model-offense' | 'model-defense' | 'gold-income' | 'none';
  /** Display only: the engine's price for a model-priced stat at the default scenario (written by the pipeline). */
  modelGoldPerPoint?: number;
  /** True for the stats whose price ÷ reference elasticity enters the GPO / GPE medians. */
  inExchangeBasket?: boolean;
}

/** Per-stat prices keyed by StatKey. `data/model/stat-values.json` wraps this as `{ meta, stats }`. */
export type StatValueTable = Record<StatKey, StatValue>;

export interface StatValuesFile {
  meta: { patch: string; generatedAt: string; note: string; modelPricesAt?: string };
  stats: StatValueTable;
}

// ---------------------------------------------------------------- items (pipeline output)

export type ItemClass =
  | 'legendary' | 'epic' | 'basic' | 'boots' | 'starter'
  | 'support-quest' | 'consumable' | 'trinket' | 'champion-specific';

export interface ItemPassiveRecord {
  ref: string;                   // "<itemId>#<index>"
  name: string;
  kind: 'passive' | 'active';
  text: string;                  // display text in player language ("60 + 5% AP"), markup stripped, numbers resolved from the bin
  /** ADDITIVE (fix round 2): the text as extracted, with raw formula tokens ("60 + 0.05 x abilityPower:total"); present
   *  when it differs from `text`. The text hashes are computed from it, so rewording `text` does not invalidate models. */
  rawText?: string;
  unique: boolean;               // wiki "unique" flag (false when the wiki does not list the effect)
  textHash: string;              // hash of this passive's text alone
  cooldown?: number | null;      // seconds (level-1 value when it scales with level)
  cooldownByLevel?: { level1: number; level18: number };
}

export interface ItemLimit { group: string; maxOwnable: number; sharedWith?: number[];
  /** ADDITIVE (fix round 2): player-language name of the limit group ("Lifeline", "boots"), for suppression reasons. */
  label?: string }

export interface ItemRecord {
  id: number;
  name: string;
  class: ItemClass;
  cost: { total: number; combine: number; sell: number };
  purchasable: boolean;
  availability: string;          // 'shop' | 'transform' | 'shop-gated' | 'shop-champion-specific'
  stats: Partial<Record<StatKey, number>>;
  tags: string[];
  buildsFrom: number[];
  buildsInto: number[];
  limits: ItemLimit[];
  transformOf?: number;          // set on the 7 transform-only items
  /** ADDITIVE: this item is a free upgrade of that item (support-quest upgrades, tier-3 boots): its cost is the cost
   *  of what was bought, nothing is paid for the upgrade itself. */
  freeUpgradeOf?: number;
  /** ADDITIVE: false for items whose efficiency is not comparable with shop purchases (free upgrades, transform-only
   *  items, items that cost nothing): present them separately, not in the default ranking. */
  rankable: boolean;
  /** ADDITIVE: one sentence on what the listed cost means for a free upgrade / transform / free item. */
  costNote?: string;
  transformsInto?: number[];
  bootsTier?: number;
  requires?: Record<string, unknown>;
  rules?: string[];
  plaintext?: string;
  icon: string;                  // file name under apps/web/public/img/item/
  passives: ItemPassiveRecord[];
  textHash: string;              // stable hash of the passive texts (see pipeline)
}

export interface ItemsFile {
  meta: { patch: string; generatedAt: string; source: string; counts: Record<string, number> };
  items: ItemRecord[];
}

// ---------------------------------------------------------------- engine API (SPEC §8)

export interface AppData {
  patch: string;
  items: ItemRecord[];
  models: ItemModel[];
  kits: ChampionKit[];
  statValues: StatValueTable;
  scenarios: Scenario[];
  /** ADDITIVE (runes, docs/SPEC-runes.md): data/generated/runes.json; absent = the engine knows no runes. */
  runes?: RuneData;
  /** ADDITIVE (runes): one encoding per rune and shard (packages/models/src/runes); runes without one count nothing. */
  runeModels?: RuneModel[];
  /** ADDITIVE (runes): default pages per champion id (data/generated/rune-pages.json), when the game data provides them. */
  runePages?: RunePages;
}

export interface EvalContext {
  championId?: string;                              // undefined = generic (wiki-compatible stats, reference-user passives)
  scenario: Scenario;
  tunables?: Record<number /* itemId */, Record<string, number>>;
  gradeFilter?: ('A' | 'B' | 'C')[];                // default all
  /**
   * ADDITIVE (release-fixlist D3): playstyle. How much of this champion's job is output (damage; for an enchanter,
   * healing and shielding) as opposed to staying alive, 0..1. Omitted = the default for the champion's build style or
   * archetype (ChampionProfile.offenseShareDefault). 'neutral' = no role weighting: role-agnostic numbers.
   * Ignored without a champion (generic mode has no role weighting).
   */
  offenseShare?: number | 'neutral';
  /**
   * ADDITIVE (fix round 3): judge a build at the stage whose gold matches it. valueBuild then uses, instead of
   * `scenario`, the preset with the same kind of target whose baselineGold is nearest the build's cost
   * (engine.stageForCost) and reports it in BuildValuation.stage; rankNextItems and rankSwaps judge BOTH sides of
   * every comparison at the stage nearest the cost after the purchase. Off by default; valueItem, tableRows and
   * championProfile never match (an item page is the item at the scenario you chose). A build far above the
   * scenario's gold is otherwise compared with reference loadouts much smaller than itself, which overstates stats
   * that multiply each other.
   */
  matchStageToBuild?: boolean;
  /**
   * ADDITIVE (runes, docs/SPEC-runes.md §2): the rune page. Champion mode only - generic mode is always rune-less
   * (the wiki-compatible numbers do not move). Omitted = 'default': the champion's default page when
   * data/generated/rune-pages.json provides one, else no runes. 'none' = no runes.
   */
  runes?: RunePageSpec;
  /** ADDITIVE (runes): tunables of rune models, by rune id (rune and item ids overlap: Conqueror and an item are both 8010). */
  runeTunables?: Record<number /* runeId */, Record<string, number>>;
}

export interface Step { label: string; value: number | string; unit?: string; formula?: string }

export interface StatLine {
  stat: StatKey; amount: number; goldPerPoint: number; genericGold: number; fit: number; gold: number; note?: string;
  /**
   * ADDITIVE (2026-12-05): champion mode, when this line's points push the sheet over a stat cap (crit chance 100%,
   * attack speed 2.5 per second, percent penetration 100%): `wasted` of `amount` points are over the cap and worth 0 g;
   * `total` is the stat on the sheet, `cap` the cap in the same points. `fit` applies to the other points.
   */
  overCap?: { wasted: number; cap: number; total: number };
}

export interface EffectValuation {
  passiveRef: string; passiveName: string; effectId: string; label: string; type: Effect['type']; grade: 'A' | 'B' | 'C';
  genericGold: number; fit: number; gold: number;
  deltaOffensePercent?: number; deltaDefensePercent?: number;
  steps: Step[];                                    // human-readable derivation, in order
  tunablesUsed: string[]; notes?: string; suppressedBy?: string;
  /** ADDITIVE: true for effects the model declares as genuine costs; their gold is zero or negative. */
  isCost?: boolean;
  /** ADDITIVE (2026-12-05): a stat granted by this passive that lands over a stat cap (see StatLine.overCap). */
  overCap?: { wasted: number; cap: number; total: number };
}

export interface ItemValuation {
  itemId: number; name: string; cost: number;
  stats: StatLine[]; effects: EffectValuation[];
  totals: { statGold: number; passiveGold: number; passiveGoldByGrade: Record<'A' | 'B' | 'C', number>;
            totalGold: number;
            /** total ÷ cost; ADDITIVE CHANGE: null for an item that costs nothing (trinkets, Kalista's spear) - not applicable, not 0%. */
            efficiency: number | null; statEfficiency: number | null /* wiki-style */;
            genericTotalGold: number; genericEfficiency: number | null };
  warnings: string[];
  /** ADDITIVE: with no champion selected, the champions the generic passive values are averaged over, and how they were chosen. */
  referenceUsers?: { championIds: string[]; basis: string };
  /**
   * ADDITIVE (release-fixlist D3): with a champion selected, the playstyle weighting applied to this item: the
   * champion's offense share, the mean share of the item's reference users, and the two multipliers on offense-channel
   * and defense-channel gold (each min(1, own ÷ reference): an off-role channel is discounted, never boosted).
   */
  role?: { offenseShare: number; referenceOffenseShare: number; offenseWeight: number; defenseWeight: number };
  /** ADDITIVE (fix round 2): set in a build when the item cannot be owned there (duplicate, item limit, seventh item): it is valued at nothing. */
  notOwnable?: string;
}

export interface BuildValuation {
  items: ItemValuation[];                           // valued in the context of the whole build
  stats: Record<string, number>;                    // final stat sheet (champion base + items) when a champion is selected
  statBreakdown: StatLine[];                        // aggregated per stat across the build
  totals: { cost: number; totalGold: number; efficiency: number | null /* null when the build costs nothing */; valuePerSlot: number; genericTotalGold: number;
            /** ADDITIVE (runes): the runes' gold equivalent (sum of `runes[].gold`), separate from totalGold; 0 without runes. */
            runeGold?: number };
  /** `effectId` is set when only that effect of the passive is suppressed (effect-level unique group). */
  suppressed: { itemId: number; passiveRef: string; effectId?: string; reason: string }[];
  warnings: string[];
  /**
   * ADDITIVE (fix round 3): present when the build was valued with `matchStageToBuild`: the stage it was judged at
   * (the preset with the same kind of target whose baselineGold is nearest the build's cost) and the scenario asked for.
   */
  stage?: { scenarioId: string; label: string; level: number; baselineGold: number; requestedScenarioId: string };
  /**
   * ADDITIVE (2026-12-05): champion mode, every capped stat the build carries beyond its cap: the stat on the sheet,
   * the cap, the wasted points, and the items they belong to (slot order: the last ones over the cap). A warning says it in words.
   */
  caps?: { stat: StatKey; total: number; cap: number; wasted: number; wastedOn: number[] }[];
  /**
   * ADDITIVE (runes): champion mode with a rune page - each rune's and shard's gold-equivalent value in this build.
   * Runes are free: this is not part of totals.totalGold or the efficiency (items ÷ item cost), but the items are
   * valued WITH the page on the sheet. Lines have genericGold 0 (generic mode is rune-less) and fit 1 unless gated.
   */
  runes?: { runeId: number; name: string; gold: number; lines: EffectValuation[]; warnings?: string[] }[];
  /** ADDITIVE (runes): the page the build was valued with (absent: no runes) and where it came from. */
  runePage?: { page: RunePage; source: 'request' | 'default'; problems: string[] };
}

export interface StatFitEntry { fit: number; unclamped: number; elasticity: number; reference: number; reason: string }

export interface ChampionProfile {
  championId: string; scenarioId: string;
  statFit: Partial<Record<StatKey, StatFitEntry>>;
  offense: { total: number; bySource: Record<'autos' | 'Q' | 'W' | 'E' | 'R' | 'passive', number> };
  ultimate: { cooldown: number; availability: number; shareOfOffense: number; isToggle: boolean;
              /** ADDITIVE: the kit's utilityShare of the ultimate (0 when it has none) and the one-line reason. `shareOfOffense` includes it. */
              utilityShare: number; utilityRationale?: string };
  effectiveHealth: number;
  parseQuality: ChampionKit['parseQuality'];
  caveats: string[];
  /** ADDITIVE (release-fixlist D3): the default playstyle (offense share) for this champion, and where it comes from. */
  offenseShareDefault: number;
  offenseShareBasis: string;
}

export interface RankedItem {
  itemId: number; goldGained: number; goldPerGold: number; valuation: ItemValuation;
  /** ADDITIVE (fix round 3): with `matchStageToBuild`, the stage both sides of this comparison were judged at. */
  stage?: BuildValuation['stage'];
}

export interface Engine {
  valueItem(itemId: number, ctx: EvalContext): ItemValuation;
  valueBuild(itemIds: number[], ctx: EvalContext): BuildValuation;
  /**
   * Gold each purchasable, rankable item would add to the build for this champion (value of build + item − value of
   * build, in the same context). Sorted by gold added; `sortBy: 'goldPerGold'` sorts by gold added per gold spent,
   * which does not favour an item for merely being expensive. Empty when the six slots are full.
   */
  rankNextItems(itemIds: number[], ctx: EvalContext, opts?: { limit?: number; classes?: string[]; sortBy?: 'goldGained' | 'goldPerGold' }): RankedItem[];
  /**
   * ADDITIVE (fix round 3): what replacing the item at index `slot` of the build with each candidate would gain.
   * Like rankNextItems, both sides are valued in the context of the build AFTER the change (same stage, same filler),
   * so "gold added" is the candidate's doing and not a change of yardstick. goldPerGold = gold gained ÷ the
   * candidate's own cost. `valuation` is the candidate as valued inside the new build.
   */
  rankSwaps(itemIds: number[], slot: number, ctx: EvalContext, opts?: { limit?: number; classes?: string[]; sortBy?: 'goldGained' | 'goldPerGold' }): RankedItem[];
  /**
   * ADDITIVE (fix round 3): the stage a build of this cost is judged at: the preset with the same kind of target as
   * `scenario` (same id suffix) whose baselineGold is nearest `cost`. Returns `scenario` itself when it is not a preset
   * or already the nearest one.
   */
  stageForCost(cost: number, scenario: Scenario): Scenario;
  /** ADDITIVE (2026-12-05, docs/SPEC-damage.md §2): one champion's abilities, attacks and item procs against a target dummy. */
  damageCalc(req: DamageCalcRequest): DamageReport;
  /** ADDITIVE (2026-12-05, docs/SPEC-dps.md §1): a deterministic timed fight against the target dummy (DPS, time to kill). */
  simulateFight(req: FightSimRequest): FightSimResult;
  /** ADDITIVE (2026-12-05, docs/SPEC-dummy-play.md §1): the player plays the champion against the dummy (Q/W/E/R, attack clicks). */
  createFightSession(req: FightSessionRequest): FightSession;
  /** ADDITIVE (2026-12-05, docs/SPEC-match.md §2): one player's game, with each item's estimated share of Riot's measured totals. */
  analyzeMatch(input: AnalyzeMatchInput, opts?: AnalyzeMatchOptions): MatchAnalysis;
  /** ADDITIVE (rune round 2): `runes` as in EvalContext (default: the champion's default page); with a page the
   *  standard loadouts carry every champion's own default page, 'none' gives the rune-less profile. */
  championProfile(championId: string, scenario: Scenario, runes?: RunePageSpec): ChampionProfile;
  tableRows(ctx: EvalContext): ItemValuation[];     // all items, memoised per context
  /** ADDITIVE (runes): the champion's default rune page (rune-pages.json), or undefined when the data has none. */
  defaultRunePage?(championId: string): RunePage | undefined;
  /** ADDITIVE (runes): why a page is not legal (empty = legal; also empty when the engine has no rune data). */
  runePageProblems?(page: RunePage): string[];
}
