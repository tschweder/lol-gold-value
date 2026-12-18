// The valuation engine (SPEC §6, §8). Pure functions over AppData; no I/O, no Node APIs.

import { CONSTANTS, ELASTICITY_STEP } from './constants.ts';
import { evaluateEffect, kitHasAllyHealOrShield } from './effects.ts';
import type { EvalPoint, StatPricing } from './effects.ts';
import { defaultOffenseShare, loadoutBag, offenseShareBasis, ratioWeights, templateFor } from './loadout.ts';
import type { LoadoutVariant } from './loadout.ts';
import { abilityRanks, bestSkillOrder, rotate } from './rotation.ts';
import { buildDamageReport } from './damage.ts';
import { analyzeMatchWith } from './match.ts';
import type { MatchServices, SheetEntry } from './match.ts';
import type { AnalyzeMatchInput, AnalyzeMatchOptions, MatchAnalysis } from './match-types.ts';
import type { CalcInput, CalcItem, DamageCalcRequest, DamageReport, SimSpec } from './damage.ts';
import type { FightSimRequest, FightSimResult } from './sim-types.ts';
import { simulateWith, sessionWith } from './sim.ts';
import type { FightSession, FightSessionRequest } from './sim-types.ts';
import type { Mods, RotationResult } from './rotation.ts';
import { addBag, CAPPED_STATS, derive, statCaps, statSheet, withStat } from './stats.ts';
import type { CappedStat } from './stats.ts';
import { STAT_KEYS, STAT_LABELS, isStatKey } from './stat-keys.ts';
import type { StatBag, StatKey } from './stat-keys.ts';
import type { AbilitySlot, ChampionKit } from './kit-types.ts';
import { TODO_REASON_PREFIX } from './model-types.ts';
import type { Amount, Effect, ItemModel, Num, ReferenceUsersHint } from './model-types.ts';
import { runePageProblems } from './rune-types.ts';
import type { RuneModel, RunePage, RunePageSpec, RuneRecord } from './rune-types.ts';
import type {
  AppData, BuildValuation, ChampionProfile, EffectValuation, Engine, EvalContext, ItemRecord, ItemValuation,
  RankedItem, Scenario, StatFitEntry, StatLine, StatValueTable, Step,
} from './types.ts';

type Grade = 'A' | 'B' | 'C';

/** Per point of a stat, in % of typical offense (O) / effective health (E): m = marginal, a = attributed (secant × synergy share). */
interface Attr { mO: number; mE: number; aO: number; aE: number }
interface Loadout {
  kit: ChampionKit; variant: LoadoutVariant; style: string; bag: StatBag; r: RotationResult; bare: RotationResult;
  /** the loadout's items only (the template): with runes, `bag` adds the default page; buyers of a stat are read from this */
  templateBag: StatBag;
  O0: number; E0: number; utilityRef: number; skillOrder: AbilitySlot[]; attr: Partial<Record<StatKey, Attr>>; kO: number; kE: number; sigma: number;
}
/**
 * Fit of a stat for a champion on a stat sheet. `fitO` / `fitE` are the parts earned through offense and through
 * effective health (so armor on a champion with armor ratios shows both), `fitU` is 1 for utility stats.
 * fit = fitO + fitE + fitU with neutral playstyle; with role weights the two parts are weighted per item.
 */
interface FitInfo { fit: number; fitO: number; fitE: number; fitU: number; unclamped: number; gold: number; reference: number; floored?: boolean }

const MANA_FLOOR_NOTE = `fit is the out-of-fight floor of ${CONSTANTS.MANA_OUT_OF_FIGHT_FLOOR}: an assumption for the mana spent on waves, poke and trades between fights, which the fight model cannot see`;

interface ScenarioCache {
  key: string;
  S: Scenario;
  loadouts: Map<string, Loadout>;
  /** Gold per 1% of typical offense / effective health (anchored on attack damage + ability power, and on health). */
  GPO: number;
  GPE: number;
  /** Gold per point of damage (GPO × 100 ÷ typical offense) and damage-equivalents of a point of health given to an ally. */
  goldPerDamage: number;
  allyHealWeight: number;
  /** Reference gold per point of a stat: the median, over the stat's users, of the attributed gain (what fit 1 means). */
  ref: Partial<Record<StatKey, number>>;
  /** The same for the marginal gain: the model price of stats the wiki does not price. */
  refM: Partial<Record<StatKey, number>>;
  /** Median marginal gain of the users in % of typical offense / effective health per point (display, exchange table). */
  refO: Partial<Record<StatKey, number>>;
  refE: Partial<Record<StatKey, number>>;
  users: Partial<Record<StatKey, string[]>>;
  exchange: { offense: { stat: StatKey; goldPerPercent: number }[]; defense: { stat: StatKey; goldPerPercent: number }[] };
  price: Record<StatKey, number>;
  ally: EvalPoint['ally'];
  allyFit: Map<StatKey, number>;
  /** Roster-median offense / effective health at the standard loadouts, and the denominators actually used. */
  meanO: number; meanE: number;
  normO(championId: string): number; normE(championId: string): number;
  generic: Map<string, GenericItem>;
  referenceUsers: Map<number, { users: string[]; basis: string; offenseShare: number }>;
}

interface EffectEval {
  key: string;                 // `${passiveRef}/${effectId}`
  passiveRef: string; passiveName: string; effectId: string; label: string; type: Effect['type']; grade: Grade; isCost?: boolean;
  /** true when the line is gated by a champion condition (requires / melee-ranged only): its fit is "applies or not". */
  gated?: boolean; applies?: boolean;
  gold: number; dOPct: number; dEPct: number;
  steps: Step[]; tunablesUsed: string[]; notes?: string; suppressedBy?: string;
  overCap?: { wasted: number; cap: number; total: number };
}
/** Points of a capped stat that a build carries beyond the cap, attributed in slot order (filler first). */
interface CapWaste {
  byEntry: Map<number, Partial<Record<StatKey, number>>>;          // entry index → wasted points of its stat block
  byGrant: Map<string, Partial<Record<StatKey, number>>>;          // `${entry index}|${passiveRef}/${effectId}` → wasted granted points
  summary: { stat: StatKey; total: number; cap: number; wasted: number; wastedOn: number[] }[];
}
interface GenericEffect { gold: number; steps: Step[]; dOPct: number; dEPct: number }
interface GenericItem { effects: Map<string, GenericEffect>; users: string[]; basis: string }

const MODEL_STATS: StatKey[] = STAT_KEYS.filter((k) => !['moveSpeedFlat', 'moveSpeedPercent', 'tenacityPercent', 'slowResistPercent', 'goldPer10', 'summonerSpellHaste', 'baseHealthRegenPercent', 'healthRegenFlatPerSecond'].includes(k));

const median = (xs: number[]): number => {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  const n = a.length;
  return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
};
/** Mean after dropping the top and bottom TRIM_SHARE of the values (plain mean for small sets). */
export function trimmedMean(xs: number[]): number {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  const k = Math.floor(a.length * CONSTANTS.TRIM_SHARE);
  let s = 0;
  for (let i = k; i < a.length - k; i++) s += a[i];
  return s / (a.length - 2 * k);
}
/**
 * The users of a stat (release-fixlist D2): champions who gain at least STAT_USER_THRESHOLD (20%) of what the 90th
 * percentile gains per point. The reference of the stat is the MEDIAN over them: fit 1 is the typical user.
 */
function usersOf<T extends { v: number }>(vals: T[]): T[] {
  if (!vals.length) return [];
  const sorted = vals.map((x) => x.v).sort((a, b) => a - b);
  const p90 = sorted[Math.floor(CONSTANTS.STAT_USER_PERCENTILE * (sorted.length - 1))];
  const top = p90 > 1e-12 ? p90 : sorted[sorted.length - 1];
  return vals.filter((x) => x.v >= CONSTANTS.STAT_USER_THRESHOLD * top && x.v > 1e-12);
}
/** True when a `stat` effect's amounts read the holder's own sheet (ratios), so it must be applied after the flat grants. */
function isRatioGrant(ef: Effect): boolean {
  if (ef.type !== 'stat') return false;
  const hasRatio = (a: Amount | Num | undefined) => typeof a === 'object' && a !== null && 'ratios' in a && (a.ratios?.length ?? 0) > 0;
  if (hasRatio(ef.adaptiveForce)) return true;
  for (const k in ef.stats) if (hasRatio(ef.stats[k as StatKey])) return true;
  return false;
}
/**
 * The price of 1% bought with a basket that spends the same gold on each anchor stat: gold spent ÷ percent obtained
 * = n ÷ Σ (1 ÷ rate), the harmonic mean of the anchors' gold-per-percent rates. (Of all single rates it is also the
 * one whose largest relative distance to the anchors is smallest.)
 */
function basketRate(rates: number[]): number {
  const pos = rates.filter((x) => x > 0);
  if (!pos.length) return 0;
  let inv = 0;
  for (const x of pos) inv += 1 / x;
  return pos.length / inv;
}
/** Points of a stat that do something: all of them, or up to the stat's cap (stats.ts statCaps). */
function usablePoints(A: number, caps: Record<CappedStat, number>, s: StatKey): number {
  const cap = (caps as Partial<Record<StatKey, number>>)[s];
  return cap === undefined ? A : Math.max(0, Math.min(A, cap));
}
const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;

function unwrapStatValues(sv: AppData['statValues']): StatValueTable {
  const maybe = sv as unknown as { stats?: unknown };
  if (maybe && typeof maybe.stats === 'object' && maybe.stats !== null && !('goldPerPoint' in (maybe.stats as object))) return maybe.stats as StatValueTable;
  return sv as StatValueTable;
}

const DIRECT_PRICED: ReadonlySet<StatKey> = new Set<StatKey>(['healShieldPowerPercent', 'mana', 'baseManaRegenPercent']);

/** Items that take one of the six item slots. */
const takesSlot = (item: ItemRecord) => item.class !== 'trinket' && item.class !== 'champion-specific';

export function createEngine(data: AppData): Engine {
  const prices0 = unwrapStatValues(data.statValues);
  for (const k of STAT_KEYS) if (!prices0[k]) throw new Error(`stat-values: no entry for "${k}"`);
  const itemsById = new Map<number, ItemRecord>(data.items.map((i) => [i.id, i]));
  const modelsById = new Map<number, ItemModel>(data.models.map((m) => [m.itemId, m]));
  const kitsById = new Map<string, ChampionKit>(data.kits.map((k) => [k.id, k]));
  const kits = data.kits;
  // runes (docs/SPEC-runes.md): optional data; without it every page counts nothing
  const runeById = new Map<number, RuneRecord>((data.runes?.runes ?? []).map((r) => [r.id, r]));
  const runeModelsById = new Map<number, RuneModel>((data.runeModels ?? []).map((m) => [m.runeId, m]));
  const scenarioCaches = new Map<string, ScenarioCache>();
  const tableCache = new Map<string, ItemValuation[]>();

  // ------------------------------------------------------------ scenario-level quantities (6.1, 6.2)

  /**
   * `runed` (rune round 2, decision 1): every champion's standard loadout carries its own default rune page (rune-pages.json),
   * so "fit 1 = the typical buyer with their usual runes" whenever the champion being valued has a rune page. Everything
   * derived from the loadouts (exchange rates, model prices, references, users) follows. Generic mode and requests with
   * runes: 'none' use the rune-less cache. Without rune pages or rune models both are the same cache.
   */
  function scenarioCache(S: Scenario, runed = false): ScenarioCache {
    if (runed && !(data.runePages && runeModelsById.size)) runed = false;
    const key = JSON.stringify(S) + (runed ? '|runes' : '');
    const hit = scenarioCaches.get(key);
    if (hit) return hit;

    // Skill order: the max order that gives the most in the champion's own standard loadout at this preset's level.
    const base = kits.map((kit) => {
      const t = templateFor(kit);
      const bag0 = loadoutBag(t.template, S.baselineGold, prices0);
      const bag = runed ? withDefaultRunes(kit, bag0, S) : bag0;
      return { kit, variant: t.variant, style: String(t.style), bag, templateBag: bag0, skillOrder: bestSkillOrder(kit, S.level, bag, S, { allyHealWeight: CONSTANTS.ALLY_HEAL_WEIGHT_START }) };
    });
    const own = CONSTANTS.NORMALISATION === 'own';

    // --- step 1: what a point of health given to an ally by a kit is worth in damage (release-fixlist D5).
    // Gold per point of damage = price ÷ (damage a point of the stat adds for its median user), averaged over attack
    // damage and ability power (D4). A healed point is worth the health price, so it counts as
    // health price ÷ gold per damage points of damage. Heals feed back into "damage per ability power" for the few
    // champions who heal, so the weight is found in two short passes over attack damage and ability power only.
    let w = CONSTANTS.ALLY_HEAL_WEIGHT_START;
    for (let pass = 0; pass < 2; pass++) {
      const perAD: { v: number; has: boolean }[] = [], perAP: { v: number; has: boolean }[] = [];
      for (const b of base) {
        const uref = b.kit.abilities.R.utilityShare ? rotate(b.kit, S.level, b.bag, S, { utilityRef: 0, allyHealWeight: w, skillOrder: b.skillOrder }).O : 0;
        const m: Mods = { utilityRef: uref, allyHealWeight: w, skillOrder: b.skillOrder };
        const r0 = rotate(b.kit, S.level, b.bag, S, m);
        perAD.push({ has: (b.templateBag.attackDamage ?? 0) > 0, v: (rotate(b.kit, S.level, withStat(b.bag, 'attackDamage', ELASTICITY_STEP.attackDamage), S, m).O - r0.O) / ELASTICITY_STEP.attackDamage });
        perAP.push({ has: (b.templateBag.abilityPower ?? 0) > 0, v: (rotate(b.kit, S.level, withStat(b.bag, 'abilityPower', ELASTICITY_STEP.abilityPower), S, m).O - r0.O) / ELASTICITY_STEP.abilityPower });
      }
      const buyers = (vals: { v: number; has: boolean }[]) => { const u = usersOf(vals); const b2 = u.filter((x) => x.has); return b2.length >= CONSTANTS.STAT_USER_MIN_BUYERS ? b2 : u; };
      const dAD = median(buyers(perAD).map((x) => x.v)), dAP = median(buyers(perAP).map((x) => x.v));
      const rates = [dAD > 1e-9 ? prices0.attackDamage.goldPerPoint / dAD : 0, dAP > 1e-9 ? prices0.abilityPower.goldPerPoint / dAP : 0].filter((x) => x > 0);
      const goldPerDamage0 = basketRate(rates);
      if (goldPerDamage0 > 0) w = prices0.health.goldPerPoint / goldPerDamage0;
    }
    const allyHealWeight = w;

    // --- step 2: standard loadouts
    const loadouts = new Map<string, Loadout>();
    for (const b of base) {
      const utilityRef = b.kit.abilities.R.utilityShare ? rotate(b.kit, S.level, b.bag, S, { utilityRef: 0, allyHealWeight, skillOrder: b.skillOrder }).O : 0;
      const m: Mods = { utilityRef, allyHealWeight, skillOrder: b.skillOrder };
      const r = rotate(b.kit, S.level, b.bag, S, m);
      const bare = rotate(b.kit, S.level, {}, S, m);
      loadouts.set(b.kit.id, { kit: b.kit, variant: b.variant, style: b.style, bag: b.bag, templateBag: b.templateBag, r, bare, O0: Math.max(r.O, 1e-9), E0: Math.max(r.E, 1e-9), utilityRef, skillOrder: b.skillOrder, attr: {}, kO: 1, kE: 1, sigma: defaultOffenseShare(b.kit) });
    }
    // "Typical champion": roster medians (robust against a few badly parsed kits).
    const all = [...loadouts.values()];
    const meanO = Math.max(median(all.map((l) => l.O0)), 1e-9), meanE = Math.max(median(all.map((l) => l.E0)), 1e-9);
    const rawHealth = median(all.map((l) => l.r.rawHealth));
    const normO = (id: string) => (own ? loadouts.get(id)!.O0 : meanO);
    const normE = (id: string) => (own ? loadouts.get(id)!.E0 : meanE);

    // --- step 3: what each stat does for each champion in its own standard loadout.
    // marginal (m): one basic item more of the stat on top of the loadout.
    // attributed (a): the rule used everywhere a stat is credited (D1) - the secant over ALL of that stat on the sheet,
    // scaled so that the stats of the sheet together claim exactly what they give together (synergy is shared, not
    // counted once per stat). A stat the template does not contain is credited its marginal gain at the same share.
    for (const lo of all) {
      const m: Mods = { utilityRef: lo.utilityRef, allyHealWeight, skillOrder: lo.skillOrder };
      const nO = normO(lo.kit.id), nE = normE(lo.kit.id);
      const sec: Partial<Record<StatKey, { o: number; e: number }>> = {};
      const caps = statCaps(lo.kit, S.level);
      let sumO = 0, sumE = 0;
      for (const s of MODEL_STATS) {
        const step = ELASTICITY_STEP[s] ?? 10;
        const fwd = rotate(lo.kit, S.level, withStat(lo.bag, s, step), S, m);
        lo.attr[s] = { mO: (fwd.O - lo.r.O) / nO * 100 / step, mE: (fwd.E - lo.r.E) / nE * 100 / step, aO: 0, aE: 0 };
        const A = lo.bag[s] ?? 0;
        if (A > 1e-9) {
          // points over a cap do nothing: the secant is spread over the points under it (usablePoints)
          const U = usablePoints(A, caps, s);
          const without = rotate(lo.kit, S.level, withStat(lo.bag, s, -A), S, m);
          const o = U > 1e-9 ? (lo.r.O - without.O) / nO * 100 / U : 0, e = U > 1e-9 ? (lo.r.E - without.E) / nE * 100 / U : 0;
          sec[s] = { o, e };
          sumO += Math.max(0, o) * U; sumE += Math.max(0, e) * U;
        }
      }
      const totalO = Math.max(0, (lo.r.O - lo.bare.O) / nO * 100), totalE = Math.max(0, (lo.r.E - lo.bare.E) / nE * 100);
      lo.kO = sumO > totalO && sumO > 1e-9 ? totalO / sumO : 1;
      lo.kE = sumE > totalE && sumE > 1e-9 ? totalE / sumE : 1;
      for (const s of MODEL_STATS) {
        const at = lo.attr[s]!;
        const o = sec[s]?.o ?? at.mO, e = sec[s]?.e ?? at.mE;
        at.aO = o > 0 ? o * lo.kO : o;
        at.aE = e > 0 ? e * lo.kE : e;
      }
    }

    // Users of a stat = its buyers: champions whose standard loadout contains the stat and who pass the elasticity
    // threshold of usersOf(). A stat no template (or hardly any) contains falls back to the threshold alone. With runes,
    // "contains" means the loadout's ITEMS (the template): a stat shard does not make every champion a buyer of attack speed.
    const buyersOf = <T extends { id: string; v: number }>(stat: StatKey, vals: T[]): T[] => {
      const byThreshold = usersOf(vals);
      const buyers = byThreshold.filter((x) => (loadouts.get(x.id)!.templateBag[stat] ?? 0) > 1e-9);
      return buyers.length >= CONSTANTS.STAT_USER_MIN_BUYERS ? buyers : byThreshold;
    };

    // --- step 4: exchange rates (release-fixlist D4). GPO is anchored on attack damage and ability power, the stats a
    // damage passive competes with: the mean of what their median users pay for 1% of typical offense. GPE is anchored
    // on health, so a shield or a heal is priced at the health rate.
    const refO: Partial<Record<StatKey, number>> = {}, refE: Partial<Record<StatKey, number>> = {};
    for (const s of MODEL_STATS) {
      refO[s] = Math.max(0, median(buyersOf(s, all.map((l) => ({ id: l.kit.id, v: l.attr[s]!.mO }))).map((x) => x.v)));
      refE[s] = Math.max(0, median(buyersOf(s, all.map((l) => ({ id: l.kit.id, v: l.attr[s]!.mE }))).map((x) => x.v)));
    }
    const offense: { stat: StatKey; goldPerPercent: number }[] = [];
    const defense: { stat: StatKey; goldPerPercent: number }[] = [];
    for (const s of MODEL_STATS) {
      const sv = prices0[s];
      if (!sv.inExchangeBasket || !(sv.goldPerPoint > 0)) continue;
      if (sv.channel === 'offense' && refO[s]! > 1e-9) offense.push({ stat: s, goldPerPercent: sv.goldPerPoint / refO[s]! });
      if (sv.channel === 'defense' && refE[s]! > 1e-9) defense.push({ stat: s, goldPerPercent: sv.goldPerPoint / refE[s]! });
    }
    const anchorO = CONSTANTS.GPO_ANCHORS.map((s) => offense.find((x) => x.stat === s)?.goldPerPercent ?? 0).filter((x) => x > 0);
    const anchorE = CONSTANTS.GPE_ANCHORS.map((s) => defense.find((x) => x.stat === s)?.goldPerPercent ?? 0).filter((x) => x > 0);
    const GPO = anchorO.length ? basketRate(anchorO) : median(offense.map((x) => x.goldPerPercent));
    const GPE = anchorE.length ? basketRate(anchorE) : median(defense.map((x) => x.goldPerPercent));

    // --- step 5: the reference of every stat, in gold per point: the median over the stat's users of what it gives
    // them through both channels. Attributed (`ref`: what fit 1 means) and marginal (`refM`: the model price).
    const ref: Partial<Record<StatKey, number>> = {}, refM: Partial<Record<StatKey, number>> = {};
    const users: Partial<Record<StatKey, string[]>> = {};
    for (const s of MODEL_STATS) {
      const ga = buyersOf(s, all.map((l) => ({ id: l.kit.id, v: Math.max(0, l.attr[s]!.aO) * GPO + Math.max(0, l.attr[s]!.aE) * GPE })));
      const gm = buyersOf(s, all.map((l) => ({ id: l.kit.id, v: Math.max(0, l.attr[s]!.mO) * GPO + Math.max(0, l.attr[s]!.mE) * GPE })));
      ref[s] = median(ga.map((x) => x.v));
      refM[s] = median(gm.map((x) => x.v));
      users[s] = ga.sort((a, b) => b.v - a.v || a.id.localeCompare(b.id)).map((x) => x.id);
    }

    const price = {} as Record<StatKey, number>;
    for (const s of STAT_KEYS) {
      const sv = prices0[s];
      switch (sv.pricing ?? 'fixed') {
        case 'model-offense': case 'model-defense': price[s] = refM[s] ?? 0; break;
        case 'gold-income': price[s] = 6 * S.minutesHeld; break;
        case 'none': price[s] = 0; break;
        default: price[s] = sv.goldPerPoint;
      }
    }

    // a typical ally's damage by kind (roster mean of shares), for amplifiers that reach allies
    const damageShare = { all: 1, attacks: 0, abilities: 0, physical: 0, magic: 0, crits: 0, ultimate: 0 };
    for (const lo of all) {
      const total = Math.max(lo.r.damage, 1e-9);
      for (const c of lo.r.components) {
        if (c.kind === 'attack') damageShare.attacks += c.dealt / total; else damageShare.abilities += c.dealt / total;
        if (c.damageType === 'physical') damageShare.physical += c.dealt / total; else if (c.damageType === 'magic') damageShare.magic += c.dealt / total;
        damageShare.crits += c.critDealt / total;
        if (c.isUltimate) damageShare.ultimate += c.dealt / total;
      }
    }
    for (const k of ['attacks', 'abilities', 'physical', 'magic', 'crits', 'ultimate'] as const) damageShare[k] /= Math.max(1, all.length);

    const sc: ScenarioCache = {
      key, S, loadouts, GPO, GPE, goldPerDamage: GPO * 100 / meanO, allyHealWeight, ref, refM, refO, refE, users,
      exchange: { offense, defense }, price,
      ally: { rawHealth, damageShare }, allyFit: new Map(),
      meanO, meanE, normO, normE,
      generic: new Map(), referenceUsers: new Map(),
    };
    scenarioCaches.set(key, sc);
    if (scenarioCaches.size > 24) scenarioCaches.delete(scenarioCaches.keys().next().value as string);
    return sc;
  }

  /** Wiki price of a stat for the stats-only number (0 for stats the wiki does not price or prices at 0). */
  function wikiPrice(s: StatKey): number {
    const sv = prices0[s];
    return sv.source === 'wiki-anchor' ? sv.goldPerPoint : 0;
  }

  /** Every rotation of a champion inside a scenario goes through here so the ultimate's utility reference and the ally-heal weight are set. */
  function rot(sc: ScenarioCache, kit: ChampionKit, bag: StatBag, mods?: Mods): RotationResult {
    const lo = sc.loadouts.get(kit.id);
    const utilityRef = lo?.utilityRef ?? 0, skillOrder = lo?.skillOrder;
    return rotate(kit, sc.S.level, bag, sc.S, mods ? { ...mods, utilityRef, allyHealWeight: sc.allyHealWeight, skillOrder } : { utilityRef, allyHealWeight: sc.allyHealWeight, skillOrder });
  }

  /** How much of a stat buff a typical ally can use: the roster mean of the stat's fit, each capped at 1 (utility stats: 1). */
  function allyFit(sc: ScenarioCache, s: StatKey): number {
    let v = sc.allyFit.get(s);
    if (v !== undefined) return v;
    if (prices0[s].channel === 'utility') v = 1;
    else {
      let sum = 0;
      for (const k of kits) sum += Math.min(1, isolatedFit(sc, k.id, s).fit);
      v = kits.length ? sum / kits.length : 1;
    }
    sc.allyFit.set(s, v);
    return v;
  }

  /**
   * Fit from what a point of the stat gives the champion (SPEC §6.3 as revised by release-fixlist D1 / D2 / D5):
   * (attributed gain through offense × GPO + through effective health × GPE) ÷ the same quantity for the stat's median
   * user. Heal and shield power is priced directly at what it adds (D5): marginal gain in gold ÷ its wiki price.
   */
  function fitOf(sc: ScenarioCache, kit: ChampionKit | undefined, s: StatKey, at: Attr | undefined): FitInfo {
    if (prices0[s].channel === 'utility' || !at) return { fit: 1, fitO: 0, fitE: 0, fitU: 1, unclamped: 1, gold: 0, reference: 0 };
    // Stats priced directly at what they add (marginal gain in gold ÷ wiki price) instead of against a median user:
    // heal and shield power (D5: one price for healing) and mana / mana regeneration (their value in one fight is
    // zero for most users and large for a few, so "the typical user" of the fight model is the out-of-fight floor).
    const direct = DIRECT_PRICED.has(s);
    const gO = Math.max(0, direct ? at.mO : at.aO) * sc.GPO, gE = Math.max(0, direct ? at.mE : at.aE) * sc.GPE;
    const reference = direct ? sc.price[s] : sc.ref[s] ?? 0;
    let fitO = reference > 1e-12 ? gO / reference : 0, fitE = reference > 1e-12 ? gE / reference : 0;
    const signed = reference > 1e-12 ? ((direct ? at.mO : at.aO) * sc.GPO + (direct ? at.mE : at.aE) * sc.GPE) / reference : 0;
    const unclamped = signed;
    const total = fitO + fitE;
    if (total > CONSTANTS.FIT_MAX) { fitO = CONSTANTS.FIT_MAX * (fitO / total); fitE = CONSTANTS.FIT_MAX - fitO; }       // the two parts sum to the cap exactly
    // Mana outside the fight (CONSTANTS.MANA_OUT_OF_FIGHT_FLOOR): for a champion that uses mana, mana and mana
    // regeneration are never worth less than the floor. Champions without mana stay at exactly 0.
    if ((s === 'mana' || s === 'baseManaRegenPercent') && kit?.usesMana && fitO + fitE < CONSTANTS.MANA_OUT_OF_FIGHT_FLOOR) {
      return { fit: CONSTANTS.MANA_OUT_OF_FIGHT_FLOOR, fitO: CONSTANTS.MANA_OUT_OF_FIGHT_FLOOR - fitE, fitE, fitU: 0, unclamped, gold: gO + gE, reference, floored: true };
    }
    return { fit: fitO + fitE, fitO, fitE, fitU: 0, unclamped, gold: gO + gE, reference };
  }

  /** Stat fit of a champion at its own standard loadout (the champion page; ranking of reference users). */
  function isolatedFit(sc: ScenarioCache, championId: string, s: StatKey): FitInfo {
    const lo = sc.loadouts.get(championId);
    return fitOf(sc, lo?.kit, s, lo?.attr[s]);
  }

  /**
   * Stat fits on an arbitrary stat sheet (a build plus its assumed filler), computed lazily. One rule (D1): for every
   * stat on the sheet, what the sheet would lose without ALL of it, per point; then all stats are scaled together so
   * that they claim exactly what the sheet's stats give together. A stat that is not on the sheet falls back to the
   * champion's standard-loadout value.
   */
  function sheetFits(sc: ScenarioCache, kit: ChampionKit, sheet: StatBag, r: RotationResult): (s: StatKey) => FitInfo {
    let attr: Partial<Record<StatKey, Attr>> | undefined;
    const cache = new Map<StatKey, FitInfo>();
    const lo = sc.loadouts.get(kit.id)!;
    const compute = () => {
      attr = {};
      const nO = sc.normO(kit.id), nE = sc.normE(kit.id);
      const caps = statCaps(kit, sc.S.level);
      let sumO = 0, sumE = 0, any = false;
      for (const s of MODEL_STATS) {
        const A = sheet[s] ?? 0;
        if (!(Math.abs(A) > 1e-9)) continue;
        // what the sheet would lose without all of the stat, per point UNDER its cap (points over a cap do nothing)
        const U = A > 0 ? usablePoints(A, caps, s) : A;
        const without = rot(sc, kit, withStat(sheet, s, -A));
        const o = Math.abs(U) > 1e-9 ? (r.O - without.O) / nO * 100 / U : 0, e = Math.abs(U) > 1e-9 ? (r.E - without.E) / nE * 100 / U : 0;
        attr[s] = { mO: o, mE: e, aO: o, aE: e };
        sumO += Math.max(0, o) * U; sumE += Math.max(0, e) * U;
        any = true;
      }
      if (!any) return;
      const totalO = Math.max(0, (r.O - lo.bare.O) / nO * 100), totalE = Math.max(0, (r.E - lo.bare.E) / nE * 100);
      const kO = sumO > totalO && sumO > 1e-9 ? totalO / sumO : 1, kE = sumE > totalE && sumE > 1e-9 ? totalE / sumE : 1;
      for (const s in attr) { const a = attr[s as StatKey]!; if (a.aO > 0) a.aO *= kO; if (a.aE > 0) a.aE *= kE; }
    };
    return (s: StatKey): FitInfo => {
      let f = cache.get(s);
      if (f) return f;
      if (!attr) compute();
      f = fitOf(sc, kit, s, attr![s] ?? lo.attr[s]);
      cache.set(s, f);
      return f;
    };
  }

  // ------------------------------------------------------------ item helpers

  function getItem(itemId: number): ItemRecord {
    const it = itemsById.get(itemId);
    if (!it) throw new Error(`Unknown item id ${itemId}`);
    return it;
  }

  function tunableValues(model: ItemModel | undefined, ctx: EvalContext): Record<string, number> | undefined {
    const given = ctx.tunables?.[model?.itemId ?? -1];
    if (!given || !model?.tunables) return undefined;
    const out: Record<string, number> = {};
    for (const k in given) {
      const t = model.tunables[k];
      if (!t || typeof given[k] !== 'number' || !Number.isFinite(given[k])) continue;
      out[k] = Math.max(t.min, Math.min(t.max, given[k]));
    }
    return out;
  }

  /** Stat-block stats the wiki does not price are valued as implicit effects, so the stats-only number stays wiki-exact. */
  function implicitEffects(item: ItemRecord): { stat: StatKey; amount: number; grade: Grade; type: Effect['type'] }[] {
    const out: { stat: StatKey; amount: number; grade: Grade; type: Effect['type'] }[] = [];
    for (const k in item.stats) {
      if (!isStatKey(k)) continue;
      const amount = item.stats[k] ?? 0;
      const sv = prices0[k];
      if (!amount || (sv.source === 'wiki-anchor' && (sv.pricing ?? 'fixed') === 'fixed')) continue;
      const pr = sv.pricing ?? 'fixed';
      out.push({ stat: k, amount, grade: pr === 'gold-income' ? 'A' : pr === 'fixed' ? 'C' : 'B', type: pr === 'gold-income' ? 'gold' : pr === 'fixed' ? 'utility' : 'stat' });
    }
    return out;
  }

  /** `suppressed` is keyed by passive ref (whole passive) or by `${passiveRef}/${effectId}` (one effect of it). */
  interface Entry { item: ItemRecord; model: ItemModel | undefined; tun: Record<string, number> | undefined; suppressed: Map<string, string>; notOwnable?: string;
    /** set on a rune or shard of the page: `item` is then a free stand-in (no stats, no cost) and `model` the rune's effects as one passive */
    rune?: { runeId: number; name: string } }
  interface Role { offenseShare: number; referenceOffenseShare: number; offenseWeight: number; defenseWeight: number }
  const NEUTRAL: Role = { offenseShare: 0.5, referenceOffenseShare: 0.5, offenseWeight: 1, defenseWeight: 1 };

  /**
   * Playstyle weights of a champion for one item (release-fixlist D3): offense-channel gold × min(1, own offense share ÷
   * that of the item's reference users), defense-channel gold × min(1, own defense share ÷ theirs). An item bought by
   * champions like this one is unchanged; the channel this champion cares less about than the item's buyers do is
   * discounted. Nothing is ever boosted: a carry's damage is not worth more because it comes from a bruiser item.
   */
  function roleFor(sc: ScenarioCache, kit: ChampionKit, entry: Entry, ctx: EvalContext): Role | undefined {
    if (ctx.offenseShare === 'neutral') return undefined;
    const own = typeof ctx.offenseShare === 'number' && Number.isFinite(ctx.offenseShare) ? Math.max(0, Math.min(1, ctx.offenseShare)) : sc.loadouts.get(kit.id)!.sigma;
    const reference = referenceUsers(sc, entry).offenseShare;
    return {
      offenseShare: own, referenceOffenseShare: reference,
      offenseWeight: reference > 1e-9 ? Math.min(1, own / reference) : 1,
      defenseWeight: 1 - reference > 1e-9 ? Math.min(1, (1 - own) / (1 - reference)) : 1,
    };
  }

  /**
   * The stat grants of the passives of `entries`, put on the sheet in three passes so that they feed each other the
   * way they do in the game: flat grants (Manaflow's mana), then grants that are a ratio of the sheet (Awe: 2% of
   * maximum mana as attack damage), then amplifiers (Rabadon's 30% of total ability power). Shared by the valuation
   * (evaluateEntries) and the damage calculator, so both read one stat sheet. `point` supplies everything an effect
   * evaluation needs except the sheet itself; `rotAt` runs the fight model at a sheet (stacks that ramp with hits).
   */
  function grantSheet(point: Omit<EvalPoint, 'bag' | 'preAmpBag' | 'r'>, startBag: StatBag, startOwn: StatBag, entries: Entry[], rotAt: (bag: StatBag) => RotationResult):
    { bag: StatBag; preAmpBag: StatBag; own: StatBag; ratioBasis?: RotationResult; granted: { entry: Entry; passiveRef: string; effectId: string; grade: Grade; granted: StatBag }[] } {
    let bag = startBag, preAmpBag = startBag, own = startOwn;
    let ratioBasis: RotationResult | undefined;
    const granted: { entry: Entry; passiveRef: string; effectId: string; grade: Grade; granted: StatBag }[] = [];
    const anyGrant = entries.some((e) => e.model?.passives.some((p) => p.effects.some((ef) => ef.type === 'stat' || ef.type === 'statAmp')));
    if (!anyGrant) return { bag, preAmpBag, own, granted };
    let grants: StatBag = {};
    const each = (pass: 'flat' | 'ratio' | 'amp', pt: EvalPoint) => {
      for (const e of entries) for (const p of e.model?.passives ?? []) {
        if (e.suppressed.has(p.ref)) continue;
        for (const ef of p.effects) {
          if ((ef.beneficiary ?? 'self') === 'ally' || ef.beneficiary === 'oneAlly' || e.suppressed.has(`${p.ref}/${ef.id}`)) continue;
          if (pass === 'amp' ? ef.type !== 'statAmp' : ef.type !== 'stat' || isRatioGrant(ef) !== (pass === 'ratio')) continue;
          const res = evaluateEffect(ef, { ...pt, tunables: e.model?.tunables, tunableValues: e.tun });
          if (res.granted) { grants = addBag(grants, res.granted); granted.push({ entry: e, passiveRef: p.ref, effectId: ef.id, grade: ef.grade, granted: res.granted }); }
        }
      }
    };
    const rA = rotAt(bag);
    each('flat', { ...point, bag, preAmpBag: bag, r: rA } as EvalPoint);
    const flatBag = addBag(bag, grants);
    own = addBag(own, grants);
    grants = {};
    ratioBasis = rotAt(flatBag);
    each('ratio', { ...point, bag: flatBag, preAmpBag: flatBag, r: ratioBasis, ratioBasis } as EvalPoint);
    preAmpBag = addBag(flatBag, grants);
    own = addBag(own, grants);
    grants = {};
    const rB = rotAt(preAmpBag);
    each('amp', { ...point, bag: preAmpBag, preAmpBag, r: rB } as EvalPoint);
    bag = addBag(preAmpBag, grants);
    own = addBag(own, grants);
    return { bag, preAmpBag, own, ratioBasis, granted };
  }

  /**
   * Who carries the points of a capped stat that are over its cap (stats.ts statCaps): walking the build's real items in
   * slot order - each item's stat block, then the stats its passives grant - every point that lands beyond the cap is
   * wasted and belongs to the item (or the passive) that put it there. The assumed filler (the stats standing in for
   * gold the build has not spent yet) is hypothetical: it comes LAST and absorbs any excess itself, so it never pushes
   * a real item over a cap, and its own excess is not reported (`summary` covers the real items only).
   */
  function allocateCaps(kit: ChampionKit, level: number, _filler: StatBag, entries: Entry[], granted: { entry: Entry; passiveRef: string; effectId: string; granted: StatBag }[]): CapWaste {
    const caps = statCaps(kit, level);
    const out: CapWaste = { byEntry: new Map(), byGrant: new Map(), summary: [] };
    for (const stat of CAPPED_STATS) {
      const cap = caps[stat];
      let running = 0, wasted = 0;
      const wastedOn: number[] = [];
      const add = (amount: number): number => {
        const before = Math.max(0, running - cap);
        running += amount;
        const w = Math.max(0, Math.max(0, running - cap) - before);
        wasted += w;
        return w;
      };
      entries.forEach((e, i) => {
        if (e.notOwnable) return;
        const w = add(e.item.stats[stat] ?? 0);
        if (w > 1e-9) { out.byEntry.set(i, { ...(out.byEntry.get(i) ?? {}), [stat]: w }); if (!e.rune && !wastedOn.includes(e.item.id)) wastedOn.push(e.item.id); }
        for (const g of granted) {
          if (g.entry !== e) continue;
          const gw = add(g.granted[stat] ?? 0);
          if (gw > 1e-9) {
            const key = `${i}|${g.passiveRef}/${g.effectId}`;
            out.byGrant.set(key, { ...(out.byGrant.get(key) ?? {}), [stat]: gw });
            if (!e.rune && !wastedOn.includes(e.item.id)) wastedOn.push(e.item.id);
          }
        }
      });
      // (the filler would come here, last: whatever it adds over the cap is its own and is not reported)
      if (wasted > 1e-9) out.summary.push({ stat, total: running, cap, wasted, wastedOn });
    }
    return out;
  }


  /**
   * Values a set of items for one champion on one stat sheet: `startBag` (the assumed filler: the part of the
   * scenario's gold the items do not use, on the champion's standard template) + the items' stats + the stats their
   * passives grant. This is the ONE valuation path (release-fixlist D1): the item page is a one-item build.
   * `roles` = playstyle weights per entry (champion mode); undefined = generic mode: no weights, and stats granted by
   * passives are priced at the plain stat price like the stat block.
   */
  function evaluateEntries(sc: ScenarioCache, kit: ChampionKit, startBag: StatBag, entries: Entry[], roles: (Role | undefined)[] | 'generic'):
    { perEntry: EffectEval[][]; bag: StatBag; r: RotationResult; own: StatBag; fit: (s: StatKey) => FitInfo; capWaste?: CapWaste } {
    const S = sc.S;
    const generic = roles === 'generic';
    let own: StatBag = {};
    for (const e of entries) own = addBag(own, e.item.stats as StatBag);
    let bag = addBag(startBag, own);
    let preAmpBag = bag;

    const nO = sc.normO(kit.id), nE = sc.normE(kit.id);
    const base = { kit, S, O0: nO, E0: nE, GPO: sc.GPO, GPE: sc.GPE, ally: sc.ally, price: (s: StatKey) => sc.price[s],
      allyFit: (s: StatKey) => allyFit(sc, s), utilityRef: sc.loadouts.get(kit.id)?.utilityRef ?? 0, allyHealWeight: sc.allyHealWeight, skillOrder: sc.loadouts.get(kit.id)?.skillOrder };
    const noPricing = (): StatPricing => ({ gold: 0, fit: 1, price: 0, cross: 0 });

    const sheet = grantSheet({ ...base, statGold: noPricing, tunables: undefined, tunableValues: undefined }, bag, own, entries, (b) => rot(sc, kit, b));
    bag = sheet.bag; preAmpBag = sheet.preAmpBag; own = sheet.own;
    const ratioBasis = sheet.ratioBasis;
    // Champion mode: points of a capped stat beyond its cap go to the items that pushed the sheet over it, in slot order
    // (the assumed filler first, then each item's stat block and the stats its passives grant, item by item).
    const capWaste = generic ? undefined : allocateCaps(kit, S.level, startBag, entries, sheet.granted);

    const r = rot(sc, kit, bag);
    const fit = sheetFits(sc, kit, bag, r);
    const perEntry: EffectEval[][] = [];
    entries.forEach((e, index) => {
      const out: EffectEval[] = [];
      const role = generic ? undefined : (roles as (Role | undefined)[])[index];
      const wO = role?.offenseWeight ?? 1, wE = role?.defenseWeight ?? 1;
      // Champion mode: a granted stat is priced at this champion's fit on this sheet, with the playstyle weights of this
      // item. Generic mode (D7): every stat a passive grants its holder is priced like the stat block, at the plain
      // price - "gold = price × amount" for stats wherever they come from. The grade of the effect says how sure the
      // amount is (uptime, stacks), not what a point is worth.
      const statGold = (s: StatKey, amount: number): StatPricing => {
        const price = sc.price[s];
        const f = fit(s);
        const weighted = f.fitO * wO + f.fitE * wE + f.fitU;
        return { gold: price * amount * weighted, fit: weighted, price, cross: 0, ...(f.floored ? { note: MANA_FLOOR_NOTE } : {}) };
      };
      const plainGold = (s: StatKey, amount: number): StatPricing => ({ gold: sc.price[s] * amount, fit: 1, price: sc.price[s], cross: 0 });
      const pt: EvalPoint = { ...base, bag, preAmpBag, r, statGold, tunables: e.model?.tunables, tunableValues: e.tun, ...(ratioBasis ? { ratioBasis } : {}), roleO: wO, roleE: wE };
      const ptPlain: EvalPoint = generic ? { ...pt, statGold: plainGold } : pt;

      for (const imp of implicitEffects(e.item)) {
        const p = (generic ? plainGold : statGold)(imp.stat, imp.amount);
        const sv = prices0[imp.stat];
        const steps: Step[] = [{ label: STAT_LABELS[imp.stat], value: imp.amount, formula: 'from the stat block; the wiki assigns it no gold value' }];
        if (imp.type === 'gold') steps.push({ label: 'Gold income', value: r2(p.gold), unit: 'g', formula: `${imp.amount} gold per 10 s × 6 × ${S.minutesHeld} minutes held` });
        else if (imp.type === 'utility') steps.push({ label: 'Estimate', value: r2(p.gold), unit: 'g', formula: `${imp.amount} × ${r2(p.price)} g. ${sv.derivation}` });
        else steps.push({ label: 'Model price', value: r2(p.price), unit: 'g per point', formula: 'what one more point gives the typical user of the stat, in gold' },
          { label: 'Gold value', value: r2(p.gold), unit: 'g', formula: `${imp.amount} × ${r2(p.price)} g × fit ${r2(p.fit)}` });
        out.push({
          key: `${e.item.id}#stats/${imp.stat}`, passiveRef: `${e.item.id}#stats`, passiveName: 'Stat block', effectId: imp.stat,
          label: `${STAT_LABELS[imp.stat]} (no wiki price)`, type: imp.type, grade: imp.grade,
          gold: p.gold, dOPct: 0, dEPct: 0, steps, tunablesUsed: [],
        });
      }

      for (const passive of e.model?.passives ?? []) {
        const supPassive = e.suppressed.get(passive.ref);
        const mine: EffectEval[] = [];
        for (const ef of passive.effects) {
          const sup = supPassive ?? e.suppressed.get(`${passive.ref}/${ef.id}`);
          const gated = ef.requires !== undefined || (ef.type === 'utility' && ef.appliesTo !== undefined && ef.appliesTo !== 'both');
          const head = { key: `${passive.ref}/${ef.id}`, passiveRef: passive.ref, passiveName: passive.name, effectId: ef.id, label: ef.label, type: ef.type, grade: ef.grade,
            ...(ef.isCost ? { isCost: true } : {}), ...(gated ? { gated: true } : {}) };
          if (sup) {
            const ev: EffectEval = { ...head, gold: 0, dOPct: 0, dEPct: 0, steps: [{ label: 'Suppressed', value: sup }], tunablesUsed: [], suppressedBy: sup, ...(ef.notes ? { notes: ef.notes } : {}) };
            out.push(ev); mine.push(ev);
            continue;
          }
          const grantWaste = capWaste?.byGrant.get(`${index}|${passive.ref}/${ef.id}`);
          const res = evaluateEffect(ef, grantWaste ? { ...ptPlain, statGold: (st: StatKey, amount: number) => {
            const w = grantWaste[st] ?? 0;
            const p = ptPlain.statGold(st, Math.max(0, amount - w));
            return w > 1e-9 ? { ...p, note: `${r2(w)} of ${r2(amount)} over the cap: worth nothing` } : p;
          } } : ptPlain);
          const applies = !gated || !(res.steps[0]?.label === 'Requires' || res.steps.some((x) => x.label === 'Applies to'));
          const ev: EffectEval = {
            ...head, gold: res.gold, dOPct: res.dO / nO * 100, dEPct: res.dE / nE * 100,
            steps: res.steps, tunablesUsed: res.tunablesUsed, ...(ef.notes ? { notes: ef.notes } : {}), ...(gated ? { applies } : {}),
          };
          if (grantWaste) for (const [st, w] of Object.entries(grantWaste)) {
            const sm = capWaste!.summary.find((x) => x.stat === st);
            if (sm && (w ?? 0) > 1e-9) ev.overCap = { wasted: w!, cap: sm.cap, total: sm.total };
          }
          out.push(ev); mine.push(ev);
        }
        // An active is optional and a player presses it when it pays. Its declared costs are therefore capped at a
        // share of what it gives this champion (ACTIVE_COST_CAP_SHARE): the model's cost (the mana assumptions
        // behind Actualizer's doubled costs) is the least certain part, and an active is never worth less than nothing.
        if (passive.kind === 'active' && !supPassive) {
          let cost = 0, benefit = 0;
          for (const x of mine) { if (x.isCost) cost += x.gold; else benefit += x.gold; }
          const cap = CONSTANTS.ACTIVE_COST_CAP_SHARE * Math.max(0, benefit);
          if (cost < 0 && -cost > cap) {
            const k = cap / -cost;
            for (const x of mine) {
              if (!x.isCost) continue;
              const full = x.gold;
              x.gold *= k; x.dOPct *= k; x.dEPct *= k;
              x.steps = [...x.steps, { label: 'Capped', value: r2(x.gold), unit: 'g', formula: `the modelled cost is ${Math.round(full)} g; the cost of an optional active is counted at no more than ${Math.round(CONSTANTS.ACTIVE_COST_CAP_SHARE * 100)}% of what the active gives (${Math.round(benefit)} g): a player uses it when it pays, and the cost model is the uncertain part` }];
            }
          }
        }
      }
      perEntry.push(out);
    });
    return { perEntry, bag, r, own, fit, ...(capWaste ? { capWaste } : {}) };
  }

  /** The filler next to a set of items: the part of the scenario's gold they do not use, on the champion's standard template. */
  function fillerBag(sc: ScenarioCache, kit: ChampionKit, gold: number): StatBag {
    return gold > 0 ? loadoutBag(templateFor(kit).template, gold, prices0) : {};
  }

  /** An item's effects for one champion as its generic row counts them: on a one-item sheet, no playstyle weights. */
  function genericEffectsFor(sc: ScenarioCache, kit: ChampionKit, entry: Entry): EffectEval[] {
    return evaluateEntries(sc, kit, fillerBag(sc, kit, sc.S.baselineGold - entry.item.cost.total), [entry], 'generic').perEntry[0];
  }

  /** Champion-adjusted value of the item's raw stat block at the champion's standard loadout (ranks reference users). */
  function statBlockValue(sc: ScenarioCache, championId: string, item: ItemRecord): number {
    let g = 0;
    for (const k in item.stats) {
      if (!isStatKey(k)) continue;
      g += sc.price[k] * (item.stats[k] ?? 0) * isolatedFit(sc, championId, k).fit;
    }
    return g;
  }

  /** Champions an item's reference users are drawn from: purchase restrictions of the item and the model's explicit hints. */
  function eligibleUsers(item: ItemRecord, hint: ReferenceUsersHint | undefined): { kits: ChampionKit[]; why: string[] } {
    const why: string[] = [];
    let pool = kits;
    const narrow = (label: string, f: (k: ChampionKit) => boolean) => {
      const next = pool.filter(f);
      if (next.length >= CONSTANTS.REFERENCE_MIN_SIZE) { pool = next; why.push(label); }      // never narrow to a handful (test fixtures, odd hints)
    };
    const req = item.requires as { purchaseIdentities?: string[]; champion?: string } | undefined;
    if (req?.purchaseIdentities?.length) {
      const ids = req.purchaseIdentities.map((x) => x.toLowerCase());
      narrow(`${ids.join(' / ')} only`, (k) => ids.includes(k.attackType));
    }
    if (req?.champion) {
      const only = kits.filter((k) => k.id.toLowerCase() === req.champion!.toLowerCase());
      if (only.length) { pool = only; why.push(`${only[0].name} only`); }
    }
    if (hint) {
      if (hint.attackType) narrow(hint.attackType, (k) => k.attackType === hint.attackType);
      if (hint.usesMana !== undefined) narrow(hint.usesMana ? 'uses mana' : 'does not use mana', (k) => k.usesMana === hint.usesMana);
      if (hint.adaptive) narrow(`${hint.adaptive} damage`, (k) => k.adaptive === hint.adaptive);
      if (hint.archetypes?.length || hint.buildStyles?.length) {
        // a champion with a build style in its kit is matched on the build style, the others on the archetype
        const label = [...(hint.buildStyles ?? []), ...(hint.archetypes ?? [])].filter((x, i, a) => a.indexOf(x) === i).join(' / ');
        narrow(label, (k) => (k.buildStyle && hint.buildStyles?.length ? hint.buildStyles.includes(k.buildStyle) : (hint.archetypes ?? []).includes(k.archetype)));
      }
      if (hint.tags?.length) narrow(`tagged ${hint.tags.join(' / ')}`, (k) => k.tags.some((t) => hint.tags!.includes(t)));
      if (hint.allyHealOrShield !== undefined) narrow(hint.allyHealOrShield ? 'heals or shields allies' : 'no ally heal or shield', (k) => kitHasAllyHealOrShield(k) === hint.allyHealOrShield);
    }
    return { kits: pool, why };
  }

  /**
   * R(item): who the generic passive values are averaged over. Among the eligible champions (purchase restrictions
   * and the model's `referenceUsers` hints), the top quartile by the champion-adjusted value of the stat block (all
   * of them with `everyone`), plus the champions the hint names (`include`). When the stat block cannot tell
   * champions apart (no stats, or only stats everyone uses alike, such as move speed) the ranking is by the
   * champion-adjusted value of what the item's passives do instead.
   */
  function referenceUsers(sc: ScenarioCache, entry: Entry): { users: string[]; basis: string; offenseShare: number } {
    const item = entry.item;
    const hit = sc.referenceUsers.get(item.id);
    if (hit) return hit;
    const hint = entry.model?.referenceUsers;
    const { kits: pool, why } = eligibleUsers(item, hint);
    const quart = hint?.everyone ? pool.length : Math.min(pool.length, Math.max(Math.min(CONSTANTS.REFERENCE_MIN_SIZE, pool.length), Math.ceil(pool.length * CONSTANTS.REFERENCE_QUANTILE)));
    let scored = pool.map((k) => ({ id: k.id, v: statBlockValue(sc, k.id, item) }));
    let max = -Infinity, min = Infinity;
    for (const x of scored) { if (x.v > max) max = x.v; if (x.v < min) min = x.v; }
    let basis = hint?.everyone ? 'every champion' : "the champions who get the most from this item's stat block";
    if (!hint?.everyone && !(max - min > 0.01 * Math.max(Math.abs(max), 1e-9))) {
      // the stat block does not discriminate: rank by what the passives are worth to each champion
      const plain: Entry = { ...entry, tun: undefined, suppressed: new Map() };
      scored = pool.map((k) => ({ id: k.id, v: genericEffectsFor(sc, k, plain).reduce((t, e) => t + e.gold, 0) }));
      basis = "the champions who get the most from this item's passives (its stat block is the same for everyone)";
    }
    const users = scored.sort((a, b) => b.v - a.v || a.id.localeCompare(b.id)).slice(0, quart).map((x) => x.id);
    const named = (hint?.include ?? []).filter((id) => kitsById.has(id) && !users.includes(id));
    users.push(...named);
    if (why.length) basis += `, among champions that are: ${why.join(', ')}`;
    if (hint?.include?.length) basis += `; always including ${hint.include.filter((id) => kitsById.has(id)).map((id) => kitsById.get(id)!.name).join(', ')}`;
    let share = 0;
    for (const id of users) share += sc.loadouts.get(id)!.sigma;
    const out = { users, basis, offenseShare: users.length ? share / users.length : 0.5 };
    sc.referenceUsers.set(item.id, out);
    return out;
  }

  function genericItem(sc: ScenarioCache, entry: Entry): GenericItem {
    const key = `${entry.item.id}|${entry.tun ? JSON.stringify(entry.tun) : ''}`;
    const hit = sc.generic.get(key);
    if (hit) return hit;
    // generic values are those of the item on its own: never with a build's suppression (the cache is per item)
    const clean: Entry = entry.suppressed.size || entry.notOwnable ? { item: entry.item, model: entry.model, tun: entry.tun, suppressed: new Map() } : entry;
    const { users, basis } = referenceUsers(sc, clean);
    const per = users.map((id) => genericEffectsFor(sc, kitsById.get(id)!, clean));
    const effects = new Map<string, GenericEffect>();
    for (let i = 0; i < (per[0]?.length ?? 0); i++) {
      const first = per[0][i];
      const gold = trimmedMean(per.map((p) => p[i].gold));
      const dO = trimmedMean(per.map((p) => p[i].dOPct));
      const dE = trimmedMean(per.map((p) => p[i].dEPct));
      // worked example: the reference user closest to the mean
      let best = 0;
      for (let u = 1; u < per.length; u++) if (Math.abs(per[u][i].gold - gold) < Math.abs(per[best][i].gold - gold)) best = u;
      const example = per[best][i];
      const steps: Step[] = [];
      if (first.type === 'ignored') steps.push(...first.steps);
      else {
        const names = users.slice(0, 5).map((id) => kitsById.get(id)?.name ?? id).join(', ');
        steps.push({ label: 'Reference users', value: users.length, formula: `${basis} (${names}${users.length > 5 ? ', …' : ''})` });
        steps.push({ label: `Example: ${kitsById.get(users[best])?.name ?? users[best]}`, value: r2(example.gold), unit: 'g', formula: 'the reference user closest to the mean; steps below' });
        for (const s of example.steps) steps.push({ ...s, label: `· ${s.label}` });
        steps.push({ label: 'Generic gold value', value: r2(gold), unit: 'g', formula: `mean over the ${users.length} reference users (top and bottom ${CONSTANTS.TRIM_SHARE * 100}% trimmed)` });
      }
      effects.set(first.key, { gold, steps, dOPct: dO, dEPct: dE });
    }
    const g: GenericItem = { effects, users, basis };
    sc.generic.set(key, g);
    return g;
  }

  function entryFor(item: ItemRecord, ctx: EvalContext): Entry {
    const model = modelsById.get(item.id);
    return { item, model, tun: tunableValues(model, ctx), suppressed: new Map() };
  }

  /** A standard loadout bag plus the stats the champion's default rune page grants on it (three passes, like a build). */
  function withDefaultRunes(kit: ChampionKit, bag: StatBag, S: Scenario): StatBag {
    const page = data.runePages?.[kit.id];
    if (!page) return bag;
    const rs = runeEntries(page, undefined);
    if (!rs.entries.some((e) => e.model)) return bag;
    const noPricing = (): StatPricing => ({ gold: 0, fit: 1, price: 0, cross: 0 });
    const point = { kit, S, O0: 1, E0: 1, GPO: 0, GPE: 0, ally: { rawHealth: 1 }, price: () => 0, statGold: noPricing, tunables: undefined, tunableValues: undefined };
    return grantSheet(point, bag, {}, rs.entries, (b) => rotate(kit, S.level, b, S, { utilityRef: 0 })).bag;
  }

  /** The stage of the preset whose level is nearest (Tunable.byStage for scenarios that are not presets). */
  function stageForLevel(level: number): Scenario['stage'] {
    let best: Scenario | undefined;
    for (const p of data.scenarios) if (!best || Math.abs(p.level - level) < Math.abs(best.level - level)) best = p;
    const st = best?.id.split('-')[0];
    return st === 'early' || st === 'mid' || st === 'late' || st === 'full' ? st : undefined;
  }

  // ------------------------------------------------------------ runes (docs/SPEC-runes.md §2)

  /** Why a page is not legal (empty when legal, and when the engine has no rune data to check it against). */
  function runeProblems(page: RunePage): string[] {
    return data.runes ? runePageProblems(page, data.runes) : [];
  }
  /** The page a request means: 'none' = no runes; omitted / 'default' = the champion's default page when the data has one. */
  function resolveRunePage(kitId: string, spec: RunePageSpec | undefined): { page: RunePage; source: 'request' | 'default'; problems: string[] } | undefined {
    const s = spec ?? 'default';
    if (s === 'none') return undefined;
    if (s === 'default') {
      const p = data.runePages?.[kitId];
      return p ? { page: p, source: 'default', problems: runeProblems(p) } : undefined;
    }
    if (!s || !Array.isArray(s.perks)) return undefined;
    return { page: s, source: 'request', problems: runeProblems(s) };
  }
  /**
   * The runes and shards of a page as build entries: a free stand-in item (no stats, no cost, no slot) carrying the
   * rune's effects as one passive "rune:<id>", so every evaluator, the stat sheet's three passes, the damage calculator
   * and the match analysis treat a rune exactly like an item passive. Runes without an encoding count nothing (warned).
   */
  function runeEntries(page: RunePage, runeTunables: Record<number, Record<string, number>> | undefined): { entries: Entry[]; warnings: string[] } {
    const entries: Entry[] = [];
    const warnings: string[] = [];
    const seen = new Map<number, number>();
    const missing: string[] = [], todo: string[] = [];
    for (const id of [...page.perks, ...page.shards]) {
      if (!Number.isFinite(id)) continue;
      const rec = runeById.get(id), m = runeModelsById.get(id);
      const name = rec?.name ?? m?.name ?? `Rune ${id}`;
      const k = (seen.get(id) ?? 0) + 1;
      seen.set(id, k);
      const ref = k === 1 ? `rune:${id}` : `rune:${id}#${k}`;
      const item = { id, name, class: 'rune', cost: { total: 0, base: 0, sell: 0 }, stats: {}, limits: [], passives: [], textHash: rec?.textHash ?? '', purchasable: false } as unknown as ItemRecord;
      let model: ItemModel | undefined;
      if (!m) missing.push(name);
      else {
        model = { itemId: id, name: m.name, reviewedPatch: m.reviewedPatch, textHash: m.textHash, ...(m.tunables ? { tunables: m.tunables } : {}),
          passives: [{ ref, name, kind: 'passive', effects: m.effects }], ...(m.modelNotes ? { modelNotes: m.modelNotes } : {}) };
        if (m.effects.some((e) => e.type === 'ignored' && e.reason.startsWith(TODO_REASON_PREFIX))) todo.push(name);
        if (rec && rec.textHash && m.textHash !== rec.textHash && k === 1) warnings.push(`${name}: the rune's text changed since its model was reviewed (patch ${m.reviewedPatch}); its value may be out of date.`);
      }
      let tun: Record<string, number> | undefined;
      const given = runeTunables?.[id];
      if (given && m?.tunables) {
        tun = {};
        for (const key in given) { const t = m.tunables[key]; if (t && typeof given[key] === 'number' && Number.isFinite(given[key])) tun[key] = Math.max(t.min, Math.min(t.max, given[key])); }
      }
      entries.push({ item, model, tun, suppressed: new Map(), rune: { runeId: id, name } });
    }
    if (missing.length) warnings.push(`No model yet for ${missing.join(', ')}: ${missing.length === 1 ? 'it counts' : 'they count'} nothing.`);
    if (todo.length) warnings.push(`Not yet encoded: ${todo.join(', ')} (${todo.length === 1 ? 'its' : 'their'} value is missing).`);
    return { entries, warnings };
  }
  const NO_GENERIC: GenericItem = { effects: new Map(), users: [], basis: '' };

  function itemWarnings(item: ItemRecord, model: ItemModel | undefined, kit: ChampionKit | undefined): string[] {
    const w: string[] = [];
    if (!model) { if (item.passives.length) w.push('No passive model for this item: only the stat block is valued.'); }
    else {
      if (model.textHash !== item.textHash) w.push(`Passive text changed since the model was reviewed (patch ${model.reviewedPatch}); the passive values may be out of date.`);
      const todo = model.passives.filter((p) => p.effects.some((e) => e.type === 'ignored' && e.reason.startsWith(TODO_REASON_PREFIX))).length;
      if (todo) w.push(`${todo} of ${model.passives.length} passives not yet encoded: their value is missing from the total.`);
    }
    if (kit) {
      const req = item.requires as { purchaseIdentities?: string[]; champion?: string } | undefined;
      if (req?.purchaseIdentities?.length && !req.purchaseIdentities.map((x) => x.toLowerCase()).includes(kit.attackType)) w.push(`${item.name} can only be bought by ${req.purchaseIdentities.join(' / ').toLowerCase()} champions.`);
      if (req?.champion && req.champion.toLowerCase() !== kit.id.toLowerCase()) w.push(`${item.name} is specific to ${req.champion}.`);
      if (kit.parseQuality === 'fallback') w.push(`${kit.name}'s kit could not be parsed; champion-specific numbers use an archetype fallback.`);
    }
    return w;
  }

  /** Stat lines of an item: wiki price × amount, and for a champion × the fit on the sheet with the item's playstyle weights. */
  function statLines(sc: ScenarioCache, item: ItemRecord, fit: ((s: StatKey) => FitInfo) | undefined, role: Role | undefined, zero = false,
    waste?: Partial<Record<StatKey, number>>, caps?: CapWaste['summary']): StatLine[] {
    const lines: StatLine[] = [];
    const wO = role?.offenseWeight ?? 1, wE = role?.defenseWeight ?? 1;
    for (const k in item.stats) {
      if (!isStatKey(k)) continue;
      const amount = item.stats[k] ?? 0;
      const sv = prices0[k];
      const wiki = wikiPrice(k);
      const priced = sv.source === 'wiki-anchor' && (sv.pricing ?? 'fixed') === 'fixed';
      const genericGold = wiki * amount;
      if (zero) { lines.push({ stat: k, amount, goldPerPoint: wiki, genericGold, fit: 0, gold: 0, note: 'not counted: the item cannot be owned in this build' }); continue; }
      if (!priced) {
        lines.push({ stat: k, amount, goldPerPoint: wiki, genericGold, fit: 1, gold: genericGold, note: 'The wiki assigns this stat no gold value; the model values it as an effect line below.' });
        continue;
      }
      if (!fit) { lines.push({ stat: k, amount, goldPerPoint: wiki, genericGold, fit: 1, gold: genericGold }); continue; }
      const f = fit(k);
      const weighted = f.fitO * wO + f.fitE * wE + f.fitU;
      // points of a capped stat that this item puts over the cap are worth nothing (allocateCaps)
      const wasted = Math.min(amount, waste?.[k] ?? 0);
      const line: StatLine = { stat: k, amount, goldPerPoint: wiki, genericGold, fit: weighted, gold: sc.price[k] * (amount - wasted) * weighted };
      const notes: string[] = [];
      if (wasted > 1e-9) {
        const sm = caps?.find((x) => x.stat === k);
        line.overCap = { wasted, cap: sm?.cap ?? 0, total: sm?.total ?? 0 };
        notes.push(`${r2(wasted)} of ${r2(amount)} over the cap (${r2(sm?.total ?? 0)} on the sheet, cap ${r2(sm?.cap ?? 0)}): worth nothing; the fit applies to the other ${r2(amount - wasted)}`);
      }
      if (f.floored) notes.push(`${MANA_FLOOR_NOTE} (the fight model alone gives ${r2(Math.max(0, f.unclamped))})`);
      else if (f.unclamped > CONSTANTS.FIT_MAX + 1e-9) notes.push(`fit clamped from ${r2(f.unclamped)}`);
      if (f.fitO > 0.005 && f.fitE > 0.005) notes.push(`${r2(f.fitO)} through damage and ${r2(f.fitE)} through survivability`);
      if (Math.abs(weighted - f.fit) > 0.005) notes.push(`playstyle: ${wO < 1 && f.fitO > 0 ? `damage counted at ${Math.round(wO * 100)}%` : ''}${wO < 1 && f.fitO > 0 && wE < 1 && f.fitE > 0 ? ', ' : ''}${wE < 1 && f.fitE > 0 ? `survivability at ${Math.round(wE * 100)}%` : ''} of what it is worth to this item's typical buyers (fit ${r2(f.fit)} before)`);
      if (notes.length) line.note = notes.join('; ');
      lines.push(line);
    }
    return lines;
  }

  function assembleValuation(item: ItemRecord, stats: StatLine[], effects: EffectValuation[], warnings: string[], ctx: EvalContext): ItemValuation {
    const allow = new Set<Grade>(ctx.gradeFilter?.length ? ctx.gradeFilter : ['A', 'B', 'C']);
    const byGrade: Record<Grade, number> = { A: 0, B: 0, C: 0 };
    let passiveGold = 0, genericPassive = 0;
    for (const e of effects) {
      byGrade[e.grade] += e.gold;
      if (allow.has(e.grade)) { passiveGold += e.gold; genericPassive += e.genericGold; }
    }
    const statGold = stats.reduce((s, l) => s + l.gold, 0);
    const wikiStatGold = stats.reduce((s, l) => s + l.genericGold, 0);
    const cost = item.cost.total;
    const totalGold = statGold + passiveGold;
    const genericTotalGold = wikiStatGold + genericPassive;
    return {
      itemId: item.id, name: item.name, cost, stats, effects,
      totals: {
        statGold, passiveGold, passiveGoldByGrade: byGrade, totalGold,
        // an item that costs nothing has no efficiency: null, not 0%
        efficiency: cost > 0 ? totalGold / cost : null,
        statEfficiency: cost > 0 ? wikiStatGold / cost : null,
        genericTotalGold, genericEfficiency: cost > 0 ? genericTotalGold / cost : null,
      },
      warnings,
    };
  }

  function toValuations(evals: EffectEval[] | undefined, generic: GenericItem, useGeneric: boolean): EffectValuation[] {
    const out: EffectValuation[] = [];
    const source = evals ?? [];
    if (useGeneric) {
      // generic mode: structure comes from the generic evaluation itself
      for (const e of source) {
        const g = generic.effects.get(e.key);
        const gold = e.suppressedBy ? 0 : g?.gold ?? 0;
        const v: EffectValuation = {
          passiveRef: e.passiveRef, passiveName: e.passiveName, effectId: e.effectId, label: e.label, type: e.type, grade: e.grade,
          genericGold: gold, fit: 1, gold, steps: e.suppressedBy ? e.steps : g?.steps ?? [], tunablesUsed: e.tunablesUsed,
        };
        if (g && !e.suppressedBy) { if (g.dOPct) v.deltaOffensePercent = g.dOPct; if (g.dEPct) v.deltaDefensePercent = g.dEPct; }
        if (e.isCost) v.isCost = true;
        if (e.notes) v.notes = e.notes;
        if (e.suppressedBy) v.suppressedBy = e.suppressedBy;
        out.push(v);
      }
      return out;
    }
    for (const e of source) {
      const g = e.suppressedBy ? 0 : generic.effects.get(e.key)?.gold ?? 0;
      // fit = this champion's value ÷ the generic value. Two cases where that ratio says nothing: a line gated by a
      // champion condition (melee / ranged only, needs mana, ...) is "applies" (1) or "does not" (0); and when the
      // item's typical buyers get nothing from the line, the fit is shown as 1.
      let fit: number;
      if (e.suppressedBy) fit = 0;
      else if (e.gated) fit = e.applies ? 1 : 0;
      else if (Math.abs(g) < 1) fit = 1;
      else fit = Math.min(CONSTANTS.EFFECT_FIT_DISPLAY_MAX, Math.max(0, e.gold / g));
      const v: EffectValuation = {
        passiveRef: e.passiveRef, passiveName: e.passiveName, effectId: e.effectId, label: e.label, type: e.type, grade: e.grade,
        genericGold: g, fit, gold: e.gold, steps: e.steps, tunablesUsed: e.tunablesUsed,
      };
      if (e.dOPct) v.deltaOffensePercent = e.dOPct;
      if (e.dEPct) v.deltaDefensePercent = e.dEPct;
      if (e.isCost) v.isCost = true;
      if (e.notes) v.notes = e.notes;
      if (e.suppressedBy) v.suppressedBy = e.suppressedBy;
      if (e.overCap) v.overCap = e.overCap;
      out.push(v);
    }
    return out;
  }

  function requireKit(championId: string): ChampionKit {
    const kit = kitsById.get(championId);
    if (!kit) throw new Error(`Unknown champion id "${championId}"`);
    return kit;
  }

  // ------------------------------------------------------------ API: valueItem

  /** The item page IS a one-item build (release-fixlist D1): same sheet, same attribution, same numbers. */
  function valueItem(itemId: number, ctx: EvalContext): ItemValuation {
    const item = getItem(itemId);
    if (ctx.championId) return valueBuildAt([itemId], ctx, undefined).items[0];
    const sc = scenarioCache(ctx.scenario);
    const entry = entryFor(item, ctx);
    return genericValuation(sc, entry, ctx);
  }

  function genericValuation(sc: ScenarioCache, entry: Entry, ctx: EvalContext): ItemValuation {
    const generic = genericItem(sc, entry);
    if (entry.notOwnable) {
      const v = assembleValuation(entry.item, statLines(sc, entry.item, undefined, undefined, true), [], itemWarnings(entry.item, entry.model, undefined), ctx);
      v.notOwnable = entry.notOwnable;
      return v;
    }
    // structure (labels, order, tunables used) from the first reference user
    const skeleton = generic.users.length ? evaluateEntries(sc, kitsById.get(generic.users[0])!, fillerBag(sc, kitsById.get(generic.users[0])!, sc.S.baselineGold - entry.item.cost.total), [entry], 'generic').perEntry[0] : [];
    const out = assembleValuation(entry.item, statLines(sc, entry.item, undefined, undefined), toValuations(skeleton, generic, true), itemWarnings(entry.item, entry.model, undefined), ctx);
    out.referenceUsers = { championIds: [...generic.users], basis: generic.basis };
    return out;
  }

  // ------------------------------------------------------------ API: valueBuild

  /** Player-language reason why an item cannot be owned next to an earlier one. */
  function limitReason(item: ItemRecord, limit: ItemRecord['limits'][number], first: string): string {
    if (limit.group === 'self') return `only one ${item.name} can be owned`;
    const label = limit.label ?? LIMIT_LABELS[limit.group];
    return label ? `cannot be owned together with ${first}: only one ${label} item` : `cannot be owned together with ${first}`;
  }

  function applySuppression(entries: Entry[]): { suppressed: BuildValuation['suppressed']; warnings: string[] } {
    const suppressed: BuildValuation['suppressed'] = [];
    const warnings: string[] = [];
    const owned = new Map<string, { count: number; first: string }>();
    const unique = new Map<string, string>();
    let slots = 0;
    for (const e of entries) {
      // --- can the item be owned at all? (six slots, item limits, duplicates of unique items)
      let violated: string | undefined;
      if (takesSlot(e.item) && slots >= CONSTANTS.MAX_BUILD_ITEMS) violated = `a build holds ${CONSTANTS.MAX_BUILD_ITEMS} items`;
      const seen = new Set<string>();
      const mine: { g: string; l: ItemRecord['limits'][number] }[] = [];
      for (const l of e.item.limits) {
        const g = l.group === 'self' ? `self:${e.item.id}` : l.group;
        if (seen.has(g)) continue;
        seen.add(g);
        mine.push({ g, l });
        const rec = owned.get(g);
        if (!violated && rec && rec.count + 1 > l.maxOwnable) violated = limitReason(e.item, l, rec.first);
      }
      if (violated) {
        // An item that cannot be owned contributes nothing: not its passives and not its stats.
        e.notOwnable = violated;
        warnings.push(`${e.item.name}: ${violated}. It is not counted.`);
        for (const p of e.model?.passives ?? []) { e.suppressed.set(p.ref, violated); suppressed.push({ itemId: e.item.id, passiveRef: p.ref, reason: violated }); }
        continue;
      }
      if (takesSlot(e.item)) slots++;
      for (const { g } of mine) { const rec = owned.get(g); if (rec) rec.count++; else owned.set(g, { count: 1, first: e.item.name }); }
      // --- unique passives and unique effects
      for (const p of e.model?.passives ?? []) {
        if (p.uniqueGroup) {
          const holder = unique.get(p.uniqueGroup);
          if (holder) {
            const reason = `${p.uniqueGroup} does not stack: it is already provided by ${holder}`;
            e.suppressed.set(p.ref, reason);
            suppressed.push({ itemId: e.item.id, passiveRef: p.ref, reason });
            continue;
          }
          unique.set(p.uniqueGroup, e.item.name);
        }
        // unique groups of single effects (Grievous Wounds on an item whose other effects do stack)
        for (const ef of p.effects) {
          if (!ef.uniqueGroup) continue;
          const holder = unique.get(ef.uniqueGroup);
          if (holder && holder !== e.item.name) {
            const reason = `${ef.uniqueGroup} does not stack: it is already provided by ${holder}`;
            e.suppressed.set(`${p.ref}/${ef.id}`, reason);
            suppressed.push({ itemId: e.item.id, passiveRef: p.ref, effectId: ef.id, reason });
          } else unique.set(ef.uniqueGroup, e.item.name);
        }
      }
    }
    return { suppressed, warnings };
  }

  function aggregate(items: ItemValuation[]): StatLine[] {
    const m = new Map<StatKey, StatLine>();
    for (const it of items) {
      if (it.notOwnable) continue;
      for (const l of it.stats) {
        const a = m.get(l.stat);
        if (!a) m.set(l.stat, { ...l, ...(l.overCap ? { overCap: { ...l.overCap } } : {}) });
        else {
          a.amount += l.amount; a.genericGold += l.genericGold; a.gold += l.gold;
          if (l.overCap) a.overCap = { wasted: (a.overCap?.wasted ?? 0) + l.overCap.wasted, cap: l.overCap.cap, total: l.overCap.total };
          if (l.note && l.note !== a.note && !(a.note ?? '').includes(l.note)) a.note = a.note ? `${a.note} | ${l.note}` : l.note;
        }
      }
    }
    for (const l of m.values()) {
      // the build-level fit of a stat is its gold ÷ (wiki price × amount): the items of a build can carry different
      // playstyle weights, so this is the gold-weighted mean of their fits
      // (over a cap: per point under it - the wasted points are worth nothing and are not part of the fit)
      const basis = l.goldPerPoint * (l.amount - (l.overCap?.wasted ?? 0));
      if (Math.abs(basis) > 1e-9) l.fit = l.gold / basis;
    }
    return [...m.values()];
  }

  /**
   * The stage a build of this cost is judged at: among the presets with the same kind of target as `scenario`
   * (the part of the id after the last "-": early-bruiser, mid-bruiser, late-bruiser, full-bruiser), the one whose
   * baselineGold is nearest the cost. A scenario that is not one of the presets' ids is returned unchanged; when the
   * nearest stage has the id of `scenario` itself, that very object is returned (so a customised preset is kept).
   */
  function stageForCost(cost: number, scenario: Scenario): Scenario {
    const cut = scenario.id.lastIndexOf('-');
    if (cut < 0) return scenario;
    const suffix = scenario.id.slice(cut);
    const stages = data.scenarios.filter((s) => s.id.endsWith(suffix) && s.id.lastIndexOf('-') === s.id.length - suffix.length);
    if (!stages.some((s) => s.id === scenario.id) || stages.length < 2) return scenario;
    let best = stages[0];
    for (const s of stages) {
      const d = Math.abs(s.baselineGold - cost), b = Math.abs(best.baselineGold - cost);
      if (d < b - 1e-9 || (Math.abs(d - b) <= 1e-9 && s.baselineGold > best.baselineGold)) best = s;
    }
    return best.id === scenario.id ? scenario : best;
  }
  const stageOf = (S: Scenario, requested: Scenario): NonNullable<BuildValuation['stage']> =>
    ({ scenarioId: S.id, label: S.label, level: S.level, baselineGold: S.baselineGold, requestedScenarioId: requested.id });
  /** Cost of the items of a build that it can actually hold (what stage matching looks at). */
  function ownableCost(itemIds: number[], ctx: EvalContext): number {
    const entries = itemIds.map((id) => entryFor(getItem(id), ctx));
    applySuppression(entries);
    return entries.reduce((sum, e) => sum + (e.notOwnable ? 0 : e.item.cost.total), 0);
  }

  function valueBuild(itemIds: number[], ctx: EvalContext): BuildValuation {
    if (!ctx.matchStageToBuild) return valueBuildAt(itemIds, ctx, undefined);
    // Budget-matched (fix round 3): the build is judged at the stage whose gold is nearest its cost, so that it is
    // compared with reference loadouts of about its own size.
    const S = stageForCost(ownableCost(itemIds, ctx), ctx.scenario);
    const b = valueBuildAt(itemIds, S === ctx.scenario ? ctx : { ...ctx, scenario: S }, undefined);
    b.stage = stageOf(S, ctx.scenario);
    return b;
  }

  /** `assumedGold` fixes the gold assumed spent on the standard loadout next to the build (rankNextItems); default: baselineGold − build cost. */
  function valueBuildAt(itemIds: number[], ctx: EvalContext, assumedGold: number | undefined): BuildValuation {
    const sc = scenarioCache(ctx.scenario);
    const S = sc.S;
    const entries = itemIds.map((id) => entryFor(getItem(id), ctx));
    const { suppressed, warnings } = applySuppression(entries);
    const owned = entries.filter((e) => !e.notOwnable);
    const cost = owned.reduce((s, e) => s + e.item.cost.total, 0);
    let items: ItemValuation[];
    let stats: Record<string, number> = {};
    const caps: NonNullable<BuildValuation['caps']> = [];
    let runes: BuildValuation['runes'];
    let runePage: BuildValuation['runePage'];

    if (!ctx.championId) {
      // generic mode is rune-less: the wiki-compatible numbers never move
      if (ctx.runes && typeof ctx.runes === 'object') warnings.push('Runes are counted for a champion only: without one the numbers are the generic, rune-less ones.');
      items = entries.map((e) => genericValuation(sc, e, ctx));
      let sum: StatBag = {};
      for (const e of owned) sum = addBag(sum, e.item.stats as StatBag);
      for (const k in sum) stats[k] = sum[k as StatKey] ?? 0;
    } else {
      const kit = requireKit(ctx.championId);
      // Gold not spent on the build is assumed spent on the champion's standard loadout template (the filler).
      const topUpGold = assumedGold ?? Math.max(0, S.baselineGold - cost);
      // The rune page sits on the sheet before the items (the champion's own, like base stats): items are valued WITH
      // it, and a capped stat's excess belongs to the items that push the sheet over the cap. Runes take no role weights.
      const rp = resolveRunePage(kit.id, ctx.runes);
      const rs = rp ? runeEntries(rp.page, ctx.runeTunables) : { entries: [] as Entry[], warnings: [] as string[] };
      const R = rs.entries.length;
      const all = [...rs.entries, ...owned];
      // with a page, the references (standard loadouts, exchange rates, what fit 1 means) carry every champion's own
      // default page; the generic values shown next to the champion's (genericGold) and the role weights stay generic
      const scR = rp ? scenarioCache(ctx.scenario, true) : sc;
      const roles = [...rs.entries.map(() => undefined), ...owned.map((e) => roleFor(sc, kit, e, ctx))];
      const res = evaluateEntries(scR, kit, fillerBag(scR, kit, topUpGold), all, roles);
      if (rp) {
        runePage = { page: rp.page, source: rp.source, problems: rp.problems };
        for (const p of rp.problems) warnings.push(`Rune page: ${p}.`);
        warnings.push(...rs.warnings);
        const allow = new Set<Grade>(ctx.gradeFilter?.length ? ctx.gradeFilter : ['A', 'B', 'C']);
        runes = rs.entries.map((e, j) => {
          const lines = toValuations(res.perEntry[j], NO_GENERIC, false);
          return { runeId: e.rune!.runeId, name: e.rune!.name, gold: lines.reduce((t, l) => t + (allow.has(l.grade) ? l.gold : 0), 0), lines,
            ...(e.model ? {} : { warnings: ['no model yet: counts nothing'] }) };
        });
      }
      let at = 0;
      items = entries.map((e) => {
        if (e.notOwnable) {
          const v = assembleValuation(e.item, statLines(sc, e.item, undefined, undefined, true), [], itemWarnings(e.item, e.model, kit), ctx);
          v.notOwnable = e.notOwnable;
          v.warnings.push(`${e.notOwnable}: not counted.`);
          return v;
        }
        const i = R + at++;
        const generic = genericItem(sc, e);
        const v = assembleValuation(e.item, statLines(scR, e.item, res.fit, roles[i], false, res.capWaste?.byEntry.get(i), res.capWaste?.summary), toValuations(res.perEntry[i], generic, false), itemWarnings(e.item, e.model, kit), ctx);
        if (roles[i]) v.role = roles[i];
        return v;
      });
      // The stat sheet shown is champion base + items + passive grants, without the assumed filler
      // (so an amplifier's grant on the sheet is the grant on what the build really owns).
      const shown = topUpGold > 0 ? evaluateEntries(scR, kit, {}, all, 'generic').own : res.own;
      stats = statSheet(derive(kit, S.level, shown));
      if (cost > 1.5 * S.baselineGold) warnings.push(`Build costs ${cost} g; the scenario assumes ${S.baselineGold} g at level ${S.level}. Stat fit is judged against champions with ${S.baselineGold} g, so pick a later preset for a fair reading.`);
      if (topUpGold > 0 && owned.length) warnings.push(`Build costs ${cost} g; the scenario assumes ${S.baselineGold} g at level ${S.level}. The remaining ${Math.round(topUpGold)} g is assumed spent on ${kit.name}'s standard ${sc.loadouts.get(kit.id)!.style} loadout when judging stat fit.`);
      for (const c of res.capWaste?.summary ?? []) {
        caps.push({ ...c, wastedOn: [...c.wastedOn] });
        const names = c.wastedOn.map((id) => getItem(id).name).join(', ');
        warnings.push(c.stat === 'attackSpeedPercent'
          ? `${r1(c.total)}% bonus attack speed: ${r1(c.wasted)}% over the ${r1(c.cap)}% that reaches the 2.5 attacks per second cap is wasted (${names}).`
          : `${r1(c.total)}% ${STAT_LABELS[c.stat].replace(/ %$/, '').toLowerCase()}: ${r1(c.wasted)}% over the ${r1(c.cap)}% cap is wasted (${names}).`);
      }
    }

    const totalGold = items.reduce((s, v) => s + v.totals.totalGold, 0);
    const genericTotalGold = items.reduce((s, v) => s + (v.notOwnable ? 0 : v.totals.genericTotalGold), 0);
    const runeGold = (runes ?? []).reduce((s, r) => s + r.gold, 0);
    return {
      items, stats, statBreakdown: aggregate(items),
      totals: { cost, totalGold, efficiency: cost > 0 ? totalGold / cost : null, valuePerSlot: owned.length ? totalGold / owned.length : 0, genericTotalGold, runeGold },
      suppressed, warnings, ...(caps.length ? { caps } : {}), ...(runes ? { runes } : {}), ...(runePage ? { runePage } : {}),
    };
  }

  // ------------------------------------------------------------ API: rankNextItems

  type RankOpts = { limit?: number; classes?: string[]; sortBy?: 'goldGained' | 'goldPerGold' };

  /** Items that could be added to `held` (the items kept): purchasable, rankable, buyable by the champion, within the item limits. */
  function candidates(held: number[], ctx: EvalContext, opts: RankOpts | undefined): ItemRecord[] {
    const classes = new Set(opts?.classes?.length ? opts.classes : ['legendary', 'epic', 'basic', 'boots', 'starter', 'support-quest']);
    const ownedIds = new Set(held);
    const ownedGroups = new Map<string, number>();
    for (const id of held) for (const l of getItem(id).limits) if (l.group !== 'self') ownedGroups.set(l.group, (ownedGroups.get(l.group) ?? 0) + 1);
    const kit = ctx.championId ? requireKit(ctx.championId) : undefined;
    const out: ItemRecord[] = [];
    for (const item of data.items) {
      // only things that are actually bought: no free upgrades, transformations or free items
      if (!classes.has(item.class) || !item.purchasable || item.cost.total <= 0 || item.rankable === false) continue;
      if (ownedIds.has(item.id) && item.limits.some((l) => l.group === 'self')) continue;
      if (item.limits.some((l) => l.group !== 'self' && (ownedGroups.get(l.group) ?? 0) >= l.maxOwnable)) continue;
      if (kit) {
        const req = item.requires as { purchaseIdentities?: string[]; champion?: string } | undefined;
        if (req?.purchaseIdentities?.length && !req.purchaseIdentities.map((x) => x.toLowerCase()).includes(kit.attackType)) continue;
        if (req?.champion && req.champion.toLowerCase() !== kit.id.toLowerCase()) continue;
      }
      out.push(item);
    }
    return out;
  }

  /**
   * Gold gained by going from the build `before` to each build `after(item)`. BOTH sides are valued in the context of
   * the build after the change: the same stage (with matchStageToBuild: the stage nearest the cost AFTER the change)
   * and the same filler (the gold that stage still assumes beyond the new build). The difference then isolates the
   * candidate and its interaction with the build; it cannot contain a windfall from judging the two sides against
   * different references. Without a filler and without stage matching this is exactly valueBuild(after) − valueBuild(before).
   */
  function rankChanges(before: number[], items: ItemRecord[], after: (item: ItemRecord) => { ids: number[]; at: number }, ctx: EvalContext, opts: RankOpts | undefined): RankedItem[] {
    const base = new Map<string, number>();
    const out: RankedItem[] = [];
    for (const item of items) {
      const next = after(item);
      const cost = next.ids.reduce((sum, id) => sum + getItem(id).cost.total, 0);
      const S = ctx.matchStageToBuild ? stageForCost(cost, ctx.scenario) : ctx.scenario;
      const at = S === ctx.scenario ? ctx : { ...ctx, scenario: S };
      const assumed = ctx.championId ? Math.max(0, S.baselineGold - cost) : undefined;
      const key = `${S.id}|${assumed ?? -1}`;
      let baseValue = base.get(key);
      if (baseValue === undefined) { baseValue = valueBuildAt(before, at, assumed).totals.totalGold; base.set(key, baseValue); }
      const v = valueBuildAt(next.ids, at, assumed);
      const goldGained = v.totals.totalGold - baseValue;
      out.push({ itemId: item.id, goldGained, goldPerGold: goldGained / item.cost.total, valuation: v.items[next.at], ...(ctx.matchStageToBuild ? { stage: stageOf(S, ctx.scenario) } : {}) });
    }
    if (opts?.sortBy === 'goldPerGold') out.sort((a, b) => b.goldPerGold - a.goldPerGold || a.itemId - b.itemId);
    else out.sort((a, b) => b.goldGained - a.goldGained || a.itemId - b.itemId);
    return opts?.limit ? out.slice(0, opts.limit) : out;
  }

  function rankNextItems(itemIds: number[], ctx: EvalContext, opts?: RankOpts): RankedItem[] {
    let slots = 0;
    for (const id of itemIds) if (takesSlot(getItem(id))) slots++;
    if (slots >= CONSTANTS.MAX_BUILD_ITEMS) return [];
    return rankChanges(itemIds, candidates(itemIds, ctx, opts), (item) => ({ ids: [...itemIds, item.id], at: itemIds.length }), ctx, opts);
  }

  /** What replacing the item in `slot` (index into itemIds) with each candidate would gain; see rankChanges. */
  function rankSwaps(itemIds: number[], slot: number, ctx: EvalContext, opts?: RankOpts): RankedItem[] {
    if (!(Number.isInteger(slot) && slot >= 0 && slot < itemIds.length)) throw new Error(`rankSwaps: slot ${slot} is not an index into the build (${itemIds.length} items)`);
    const kept = itemIds.filter((_, i) => i !== slot);
    const items = candidates(kept, ctx, opts).filter((item) => item.id !== itemIds[slot]);
    return rankChanges(itemIds, items, (item) => ({ ids: itemIds.map((id, i) => (i === slot ? item.id : id)), at: slot }), ctx, opts);
  }

  // ------------------------------------------------------------ API: championProfile

  function fitReason(sc: ScenarioCache, kit: ChampionKit, s: StatKey, f: FitInfo, lo: Loadout): string {
    const pct = Math.round(f.unclamped * 100);
    const both = f.fitO > 0.005 && f.fitE > 0.005 ? ` (${r2(f.fitO)} through damage, ${r2(f.fitE)} through survivability)` : '';
    const generic = `${kit.name} gains ${pct}% of what the typical user of this stat gains per point${both}`;
    if ((s === 'mana' || s === 'baseManaRegenPercent') && !kit.usesMana) return `${kit.name} uses ${kit.resource === 'None' || !kit.resource ? 'no resource' : kit.resource}, not mana.`;
    if (s === 'mana' || s === 'baseManaRegenPercent') {
      const floor = CONSTANTS.MANA_OUT_OF_FIGHT_FLOOR;
      const assumed = `Fit ${floor} is an assumed floor for what mana pays for outside fights (waves, poke, trades), which the fight model cannot see`;
      if (lo.r.manaFactor >= 1 - 1e-9) return `${assumed}. In the fight itself ${kit.name} has mana to spare: even a fight started on a fifth of the mana bar pays for the whole rotation (${Math.round(lo.r.manaNeed)} mana).`;
      const inFight = `on average ${kit.name} can pay for ${Math.round(lo.r.manaFactor * 100)}% of the mana the rotation wants (${Math.round(lo.r.manaNeed)} wanted; a fight starts with 20% to 80% of the ${Math.round(lo.r.d.mana)} mana pool plus what regenerates in ${sc.S.fightInterval} s), dropping the least mana-efficient casts first`;
      if (f.floored) return `${assumed}. The fight model alone gives ${r2(Math.max(0, f.unclamped))}: ${inFight}.`;
      return `${generic}: ${inFight}. (Above the out-of-fight floor of ${floor}.)`;
    }
    if (s === 'abilityPower' && ratioWeights(kit).ap === 0) return 'No AP ratios anywhere in the kit.';
    if (s === 'ultimateHaste') {
      const R = lo.r.abilities.R;
      const share = Math.round(100 * lo.r.bySource.R / lo.O0);
      if (kit.abilities.R.isToggle) return 'The ultimate is a toggle: it is never waiting on its cooldown, so ultimate haste adds nothing.';
      if (R.rank === 0) return `No ultimate before level 6.`;
      const util = lo.r.utility > 0 ? ` (${Math.round(100 * lo.r.utility / lo.O0)} points of that are its utility: ${kit.abilities.R.utilityRationale ?? 'not damage, healing or shielding'})` : '';
      const self = f.fitE > 0.005 && share === 0 ? ` Its value to ${kit.name} is survivability (a heal or shield on the ultimate), not damage.` : '';
      return `The ultimate is ${share}% of offense${util} and is ready in ${Math.round(R.availability * 100)}% of fights (${r1(R.cooldown)} s cooldown, a fight every ${sc.S.fightInterval} s on average: ${sc.S.fightInterval} ÷ (${sc.S.fightInterval} + ${r1(R.cooldown)})): haste makes it ready for more of them.${self}`;
    }
    if (s === 'attackSpeedPercent' || s === 'critChancePercent' || s === 'critDamagePercent' || s === 'onHitDamage' || s === 'lifeStealPercent') {
      return `${generic}: basic attacks are ${Math.round(100 * lo.r.bySource.autos / lo.O0)}% of offense (attacking ${Math.round(kit.autoUptime * 100)}% of the fight).`;
    }
    if (s === 'abilityHaste' || s === 'basicAbilityHaste') return `${generic}: abilities are ${Math.round(100 * (lo.O0 - lo.r.bySource.autos) / lo.O0)}% of offense.`;
    if (s === 'healShieldPowerPercent') return `Priced at what it adds: ${r2(f.gold)} g per point for ${kit.name} against the wiki's ${r2(f.reference)} g (heals and shields on allies at the health price; they are ${Math.round(100 * lo.r.allyHealShield * lo.r.allyHealWeight / lo.O0)}% of ${kit.name}'s output).`;
    if (prices0[s].channel === 'utility') return 'Utility stat: not champion-adjusted in v1 (fit 1).';
    return `${generic}.`;
  }

  function championProfile(championId: string, scenario: Scenario, runes?: RunePageSpec): ChampionProfile {
    const kit = requireKit(championId);
    // with the champion's rune page (default: its default page), the standard loadouts carry everyone's default page
    const page = resolveRunePage(kit.id, runes);
    const sc = scenarioCache(scenario, !!page);
    const lo = sc.loadouts.get(kit.id)!;
    const statFit: Partial<Record<StatKey, StatFitEntry>> = {};
    for (const s of STAT_KEYS) {
      const f = isolatedFit(sc, kit.id, s);
      // elasticity / reference: gold per point for this champion and for the stat's median user (fit = their ratio)
      statFit[s] = { fit: f.fit, unclamped: f.unclamped, elasticity: f.gold, reference: f.reference, reason: fitReason(sc, kit, s, f, lo) };
    }
    const R = lo.r.abilities.R;
    const caveats: string[] = [];
    if (kit.parseQuality !== 'full') caveats.push(`Kit data quality: ${kit.parseQuality}. Some abilities are approximated.`);
    for (const o of kit.overridesApplied ?? []) caveats.push(`Override: ${o}`);
    for (const n of kit.notes ?? []) caveats.push(n);
    const utilityShare = kit.abilities.R.utilityShare ?? 0;
    if (utilityShare > 0) caveats.push(`Ultimate utility: ${kit.abilities.R.utilityRationale ?? kit.abilities.R.name}. It is not damage, healing or shielding, so it is counted as ${Math.round(utilityShare * 100)}% of ${kit.name}'s output in a fight where the ultimate is up (a judgment value from the kit review); this is what ultimate haste is worth to ${kit.name} beyond the ultimate's own numbers.`);
    caveats.push(`Standard loadout: ${lo.style} (${lo.variant}) template${kit.buildStyle ? '' : ' (archetype default: the kit names no build style)'}, ${sc.S.baselineGold} g at level ${sc.S.level}.`);
    if (page && sc.key.endsWith('|runes')) caveats.push(`Rune page: ${page.source === 'default' ? `${kit.name}'s default page` : 'the page asked for'}; every champion's standard loadout carries its own default page, so fit 1 is the typical buyer with their usual runes (runes: 'none' for the rune-less profile).`);
    if (kit.resourcePool) caveats.push(`${kit.resource}: ${kit.resourcePool.max} with ${kit.resourcePool.regenPerSecond} per second; abilities that cost it are limited like mana.`);
    return {
      championId, scenarioId: scenario.id, statFit,
      offense: { total: lo.r.O, bySource: { ...lo.r.bySource } },
      ultimate: { cooldown: R.cooldown, availability: R.availability, shareOfOffense: lo.r.bySource.R / lo.O0, isToggle: kit.abilities.R.isToggle,
        utilityShare, ...(kit.abilities.R.utilityRationale ? { utilityRationale: kit.abilities.R.utilityRationale } : {}) },
      effectiveHealth: lo.r.E,
      parseQuality: kit.parseQuality,
      caveats,
      offenseShareDefault: lo.sigma,
      offenseShareBasis: offenseShareBasis(kit),
    };
  }

  // ------------------------------------------------------------ API: tableRows

  function tableRows(ctx: EvalContext): ItemValuation[] {
    const key = `${JSON.stringify(ctx.scenario)}|${ctx.championId ?? ''}|${ctx.tunables ? JSON.stringify(ctx.tunables) : ''}|${(ctx.gradeFilter ?? []).join('')}|${ctx.offenseShare ?? ''}|${ctx.championId ? JSON.stringify(ctx.runes ?? 'default') + JSON.stringify(ctx.runeTunables ?? {}) : ''}`;
    const hit = tableCache.get(key);
    if (hit) return hit;
    const rows = data.items.map((it) => valueItem(it.id, ctx));
    tableCache.set(key, rows);
    if (tableCache.size > 24) tableCache.delete(tableCache.keys().next().value as string);
    return rows;
  }

  // ------------------------------------------------------------ API: damageCalc (docs/SPEC-damage.md §2)

  /**
   * What one cast, attack or item proc does to a target dummy. Reads the valuation's stat sheet (base stats by level,
   * the items' stat blocks, the stats their passives grant in the same three passes, amplifiers) and the fight
   * model's mitigation; values nothing. The fight constants (for the few stat grants that ramp with a fight's hits)
   * are those of the default preset.
   */
  function damageCalc(req: DamageCalcRequest, sim?: SimSpec, session?: CalcInput['session']): DamageReport {
    const kit = requireKit(req.championId);
    const warnings: string[] = [];
    const level = Math.max(1, Math.min(18, Math.round(Number.isFinite(req.level) ? req.level : 1)));
    if (level !== req.level) warnings.push(`Level ${req.level} is not a champion level: level ${level} used.`);
    const def = data.scenarios[0];
    const target = req.target;
    const S: Scenario = { ...def, id: 'damage-dummy', label: 'Target dummy', level, baselineGold: 0, stage: stageForLevel(level),
      holderHealthPercent: Math.max(0, Math.min(100, req.holderHealthPercent ?? 100)),
      target: { maxHealth: Math.max(0, target.maxHealth), armor: target.armor, magicResist: target.magicResist, avgHealthPercent: Math.max(0, Math.min(100, target.currentHealthPercent ?? 100)) } };
    // skill order: the engine's, at the default preset (what the champion page uses)
    const skillOrder = def ? scenarioCache(def).loadouts.get(kit.id)?.skillOrder : undefined;
    const ranks = abilityRanks(kit, level, skillOrder);
    for (const slot of ['Q', 'W', 'E', 'R'] as const) {
      const want = req.ranks?.[slot];
      if (want === undefined) continue;
      const max = kit.abilities[slot].maxRank;
      const r = Math.max(0, Math.min(max, Math.round(want)));
      if (r !== want) warnings.push(`${slot} rank ${want} is outside 0..${max}: rank ${r} used.`);
      ranks[slot] = r;
    }
    const spent = ranks.Q + ranks.W + ranks.E + ranks.R;
    if (spent > level) warnings.push(`${spent} ability points at level ${level}: a champion has only ${level}.`);
    const rLimit = level >= 16 ? 3 : level >= 11 ? 2 : level >= 6 ? 1 : 0;
    if (ranks.R > rLimit) warnings.push(`Ultimate rank ${ranks.R} is not available before level ${ranks.R === 1 ? 6 : ranks.R === 2 ? 11 : 16}.`);

    // items: limits and unique passives as in a build; an item the build cannot hold contributes nothing
    const ids = (req.itemIds ?? []).filter((id) => itemsById.has(id) || (warnings.push(`Unknown item id ${id}: ignored.`), false));
    const ctx: EvalContext = { scenario: S, championId: kit.id, ...(req.tunables ? { tunables: req.tunables } : {}) };
    const entries = ids.map((id) => entryFor(getItem(id), ctx));
    const sup = applySuppression(entries);
    warnings.push(...sup.warnings);
    const owned = entries.filter((e) => !e.notOwnable);

    // the stat sheet: base by level + item stats + manual stats, then the passives' grants (shared with the valuation)
    let own: StatBag = {};
    for (const e of owned) own = addBag(own, e.item.stats as StatBag);
    const extra: StatBag = {};
    for (const k in req.extraStats ?? {}) {
      if (!isStatKey(k)) { warnings.push(`Unknown stat "${k}" in extraStats: ignored.`); continue; }
      const v = req.extraStats![k as StatKey];
      if (typeof v === 'number' && Number.isFinite(v)) extra[k as StatKey] = v;
    }
    const start = addBag(own, extra);
    // the rune page (docs/SPEC-runes.md §2): its stats on the sheet, its procs and amplifiers next to the items'
    const rp = resolveRunePage(kit.id, req.runes);
    const rs = rp ? runeEntries(rp.page, req.runeTunables) : { entries: [] as Entry[], warnings: [] as string[] };
    if (rp) { for (const p of rp.problems) warnings.push(`Rune page: ${p}.`); warnings.push(...rs.warnings); }
    const noPricing = (): StatPricing => ({ gold: 0, fit: 1, price: 0, cross: 0 });
    const point = { kit, S, O0: 1, E0: 1, GPO: 0, GPE: 0, ally: { rawHealth: 1 }, price: () => 0, statGold: noPricing, tunables: undefined, tunableValues: undefined, skillOrder };
    const rotAt = (b: StatBag) => rotate(kit, level, b, S, { utilityRef: 0, ...(skillOrder ? { skillOrder } : {}) });
    const sheet = grantSheet(point, start, own, [...rs.entries, ...owned], rotAt);
    // Rune stats that stack with the holder's hits (Conqueror-like ramps): the sheet carries the fight model's
    // average; the combo re-reads the sheet at the stacks reached before each step (comboRamps / sheetAt).
    const comboRamps: NonNullable<CalcInput['comboRamps']> = [];
    rs.entries.forEach((e, j) => {
      for (const p of e.model?.passives ?? []) for (const ef of p.effects) {
        if (ef.type !== 'stat' || !ef.stacks?.ramp || ((ef.beneficiary ?? 'self') !== 'self' && ef.beneficiary !== 'team')) continue;
        const rp = ef.stacks.ramp;
        comboRamps.push({ name: e.rune!.name, entry: j, effectId: ef.id, stacks: rp.stacks, hitsPerStack: rp.hitsPerStack ?? 1, hits: rp.hits,
          ...(rp.perAttack !== undefined ? { perAttack: rp.perAttack } : {}), ...(rp.perAbility !== undefined ? { perAbility: rp.perAbility } : {}) });
      }
    });
    const rampKeys = new Set(comboRamps.map((c) => `${c.entry}|${c.effectId}`));
    for (const g of sheet.granted) {
      if (g.grade === 'A') continue;
      const what = Object.entries(g.granted).filter(([, v]) => Math.abs(v ?? 0) > 1e-9).map(([k, v]) => `${Math.round((v ?? 0) * 100) / 100} ${STAT_LABELS[k as StatKey]}`).join(', ');
      const j = rs.entries.indexOf(g.entry);
      if (!what) continue;
      if (j >= 0 && rampKeys.has(`${j}|${g.effectId}`)) warnings.push(`${g.entry.item.name}: ${what} at the fight model's average stacks in the ability and attack lines; the combo stacks it hit by hit.`);
      else warnings.push(`${g.entry.item.name}: ${what} from a ${g.entry.rune ? 'rune' : 'passive'} at its modelled average (uptime or stacks; change it with the ${g.entry.rune ? 'rune' : "item"}'s tunables).`);
    }
    const sheetCache = new Map<string, { d: ReturnType<typeof derive>; rawCrit: number }>();
    const sheetAt = (stacks: number[]) => {
      const key = stacks.map((x) => x.toFixed(4)).join('|');
      let hit = sheetCache.get(key);
      if (hit) return hit;
      // the same sheet with each ramp at a fixed stack count instead of the fight model's average
      const fixed = rs.entries.map((e, j) => {
        const mine = comboRamps.map((c, i) => ({ c, i })).filter((x) => x.c.entry === j);
        if (!mine.length || !e.model) return e;
        const passives = e.model.passives.map((p) => ({ ...p, effects: p.effects.map((ef) => {
          const m = mine.find((x) => x.c.effectId === ef.id);
          return m && ef.type === 'stat' ? { ...ef, stacks: { max: m.c.stacks, average: stacks[m.i] } } : ef;
        }) }));
        return { ...e, model: { ...e.model, passives } };
      });
      const sh = grantSheet(point, start, own, [...fixed, ...owned], rotAt);
      hit = { d: derive(kit, level, sh.bag), rawCrit: sh.bag.critChancePercent ?? 0 };
      sheetCache.set(key, hit);
      return hit;
    };
    const d = derive(kit, level, sheet.bag);
    const items: CalcItem[] = entries.map((e) => {
      const set = new Set<string>(e.suppressed.keys());
      const actives = e.item.passives.filter((p) => p.kind === 'active').map((p) => ({ ref: p.ref, name: p.name, ...(typeof p.cooldown === 'number' && p.cooldown > 0 ? { cooldown: p.cooldown } : {}), ...(e.item.class === 'consumable' ? { consumable: true } : {}) }));
      return { itemId: e.item.id, name: e.item.name, ...(e.model ? { model: e.model } : {}), ...(e.tun ? { tun: e.tun } : {}), suppressed: set, ...(e.notOwnable ? { notOwnable: e.notOwnable } : {}),
        ...(e.item.icon ? { icon: e.item.icon } : {}), ...(actives.length ? { actives } : {}) };
    });
    for (const e of rs.entries) {
      const rec = runeById.get(e.rune!.runeId);
      items.push({ itemId: e.rune!.runeId, name: e.rune!.name, ...(e.model ? { model: e.model } : {}), ...(e.tun ? { tun: e.tun } : {}), suppressed: new Set(), rune: true,
        ...(rec?.icon ? { icon: rec.icon } : {}), ...(rec && rec.row === 0 && rec.tree !== 'Shards' ? { keystone: true } : {}) });
    }
    const report = buildDamageReport({ kit, level, ranks, d, rawCritChancePercent: sheet.bag.critChancePercent ?? 0, S, target,
      crit: req.crit ?? 'expected', items, ...(req.combo ? { combo: req.combo } : {}), ...(req.stacks ? { stacks: req.stacks } : {}), ...(skillOrder ? { skillOrder } : {}), warnings,
      ...(comboRamps.length ? { comboRamps, sheetAt } : {}), ...(sim ? { sim } : {}), ...(session ? { session } : {}) });
    if (rp) report.runePage = { page: rp.page, source: rp.source, problems: rp.problems };
    const raw = sheet.bag.critChancePercent ?? 0;
    report.stats = {
      ...statSheet(d),
      baseAttackDamage: d.baseAD, bonusHealth: d.bonusHealth, bonusArmor: d.bonusArmor, bonusMagicResist: d.bonusMR,
      critChancePercentRaw: raw,                       // before the 100% cap
      critChancePercentEffective: d.critChance * 100,  // what crits use: min(100, raw)
      armorPenFlat: d.lethality,                       // lethality is flat armor penetration, 1:1 at every level (since V14.1)
    };
    if (raw > 100 + 1e-9) report.warnings.push(`${Math.round(raw * 10) / 10}% critical strike chance: everything over the 100% cap is wasted.`);
    return report;
  }

  // ------------------------------------------------------------ API: simulateFight (docs/SPEC-dps.md §1)

  function simulateFight(req: FightSimRequest): FightSimResult {
    requireKit(req.championId);
    return simulateWith(req, (r, sim) => damageCalc(r, sim), (id) => requireKit(id));
  }

  /** docs/SPEC-dummy-play.md §1: a player-driven fight on the same machine as simulateFight */
  function createFightSession(req: FightSessionRequest): FightSession {
    requireKit(req.championId);
    return sessionWith(req, (r, session) => damageCalc(r, undefined, session), (id) => requireKit(id));
  }

  // ------------------------------------------------------------ API: analyzeMatch (docs/SPEC-match.md §2)

  const kitsByKey = new Map<number, ChampionKit>(data.kits.map((k) => [k.key, k]));
  const goldValueCache = new Map<string, number>();
  const matchServices: MatchServices = {
    patch: data.patch,
    get defaultScenario() { return data.scenarios[0]; },
    kitFor: (key, name) => kitsByKey.get(key) ?? kitsById.get(name) ?? data.kits.find((k) => k.name.toLowerCase() === name.toLowerCase()),
    item: (id) => itemsById.get(id),
    modelOf: (id) => modelsById.get(id),
    allTransforms: (id) => data.items.filter((i) => i.transformOf === id).map((i) => i.id),
    skillOrder: (kit) => (data.scenarios[0] ? scenarioCache(data.scenarios[0]).loadouts.get(kit.id)?.skillOrder : undefined),
    sheet: (kit, level, itemIds, S, ranks, tunables, runePage) => {
      const ctx: EvalContext = { scenario: S, championId: kit.id, ...(tunables ? { tunables } : {}) };
      const entries = itemIds.filter((id) => itemsById.has(id)).map((id) => entryFor(getItem(id), ctx));
      applySuppression(entries);
      const owned = entries.filter((e) => !e.notOwnable);
      // the player's real page (no default page here: a match without perks has no runes)
      const rs = runePage ? runeEntries(runePage, undefined) : { entries: [] as Entry[], warnings: [] as string[] };
      let own: StatBag = {};
      for (const e of owned) own = addBag(own, e.item.stats as StatBag);
      const noPricing = (): StatPricing => ({ gold: 0, fit: 1, price: 0, cross: 0 });
      const point = { kit, S, O0: 1, E0: 1, GPO: 0, GPE: 0, ally: { rawHealth: 1 }, price: () => 0, statGold: noPricing, tunables: undefined, tunableValues: undefined, ranks };
      const sheet = grantSheet(point, own, own, [...rs.entries, ...owned], (b) => rotate(kit, level, b, S, { utilityRef: 0, ranks }));
      const perItem = new Map<number, StatBag>();
      const perRune: StatBag[] = rs.entries.map(() => ({}));
      for (const e of owned) perItem.set(e.item.id, addBag(perItem.get(e.item.id) ?? {}, e.item.stats as StatBag));
      for (const g of sheet.granted) {
        const j = rs.entries.indexOf(g.entry);
        if (j >= 0) perRune[j] = addBag(perRune[j], g.granted);
        else perItem.set(g.entry.item.id, addBag(perItem.get(g.entry.item.id) ?? {}, g.granted));
      }
      const averaged: string[] = [];
      for (const g of sheet.granted) if (g.grade !== 'A') averaged.push(`${g.entry.item.name}: stats granted by ${g.entry.rune ? 'the rune' : 'a passive'} are counted at the ${g.entry.rune ? 'rune' : 'item'} model's average (uptime or stacks).`);
      const sheetEntries: SheetEntry[] = owned.map((e) => ({ itemId: e.item.id, ...(e.model ? { model: e.model } : {}), ...(e.tun ? { tun: e.tun } : {}), suppressed: new Set(e.suppressed.keys()) }));
      rs.entries.forEach((e, j) => sheetEntries.push({ itemId: e.rune!.runeId, ...(e.model ? { model: e.model } : {}), suppressed: new Set(), runeSlot: j }));
      return { bag: sheet.bag, perItem, averaged, entries: sheetEntries, ...(rs.entries.length ? { perRune } : {}) };
    },
    goldValue: (itemId, kitId, gold, runePage) => {
      const def = data.scenarios.find((x) => x.id === 'mid-bruiser') ?? data.scenarios[0];
      const S = stageForCost(gold, def);
      const key = `${itemId}|${kitId}|${S.id}|${runePage ? JSON.stringify(runePage) : ''}`;
      let v = goldValueCache.get(key);
      if (v === undefined) { v = valueItem(itemId, { scenario: S, championId: kitId, runes: runePage ?? 'none' }).totals.totalGold; goldValueCache.set(key, v); }
      return v;
    },
    rune: (id) => runeById.get(id),
    stageForLevel: (level) => stageForLevel(level),
    hasRuneModel: (id) => runeModelsById.has(id),
  };
  function analyzeMatch(input: AnalyzeMatchInput, opts?: AnalyzeMatchOptions): MatchAnalysis {
    return analyzeMatchWith(matchServices, input, opts);
  }

  const engine: Engine & { debug: EngineDebug } = {
    valueItem, valueBuild, rankNextItems, rankSwaps, stageForCost, championProfile, tableRows, damageCalc: (req: DamageCalcRequest) => damageCalc(req), analyzeMatch, simulateFight, createFightSession,
    defaultRunePage: (championId: string) => data.runePages?.[championId],
    runePageProblems: (page: RunePage) => runeProblems(page),
    debug: {
      exchangeRates(scenario: Scenario, runed = false) {
        const sc = scenarioCache(scenario, runed);
        return { GPO: sc.GPO, GPE: sc.GPE, meanO: sc.meanO, meanE: sc.meanE, offense: sc.exchange.offense, defense: sc.exchange.defense, prices: { ...sc.price },
          refO: { ...sc.refO }, refE: { ...sc.refE }, ref: { ...sc.ref }, goldPerDamage: sc.goldPerDamage, allyHealWeight: sc.allyHealWeight };
      },
      referenceUsers(itemId: number, scenario: Scenario) { return [...referenceUsers(scenarioCache(scenario), entryFor(getItem(itemId), { scenario })).users]; },
      statUsers(stat: StatKey, scenario: Scenario, runed = false) { return [...(scenarioCache(scenario, runed).users[stat] ?? [])]; },
      loadout(championId: string, scenario: Scenario, runed = false) {
        const lo = scenarioCache(scenario, runed).loadouts.get(requireKit(championId).id)!;
        return { variant: lo.variant, style: lo.style, bag: { ...lo.bag }, templateBag: { ...lo.templateBag }, O: lo.O0, E: lo.E0, rotation: lo.r, synergyShare: { offense: lo.kO, defense: lo.kE }, skillOrder: [...lo.skillOrder] };
      },
    },
  };
  return engine;
}

/** Player-language names of the game's item limit groups (items.json `limits[].group`), for suppression reasons. */
export const LIMIT_LABELS: Record<string, string> = {
  Boots: 'pair of boots', BootsWithoutActives: 'pair of boots', LifelineItems: 'Lifeline', TearItems: 'Tear of the Goddess', LastWhisper: 'Last Whisper (armor penetration)',
  VoidPen: 'Void (magic penetration)', CleaveItems: 'Hydra / Tiamat', ImmolateItems: 'Immolate (burn aura)', Quicksilver: 'Quicksilver', EternityItems: 'Eternity (Catalyst)',
  StopwatchGroup: 'stasis', Glory: 'Glory (Dark Seal / Mejai\'s)', GoldItems: 'starting gold or jungle', DoransItems: 'starting', HuntersTalismanGroup: 'jungle companion', Potion: 'potion',
  TheBlackSpear: 'Black Spear', '{8b55a7b3}': 'Spellblade (Sheen)', '{3541a6d4}': 'Hydra', '{2bb000ae}': "Archangel's / Seraph's", '{29affd88}': 'Manamune / Muramana',
  '{f842a497}': 'Whispering Circlet / Diadem', '{3fcdbdac}': 'Annul (spell shield)', '{87f1e822}': 'Thorns', 3121: "Winter's Approach / Fimbulwinter",
};

/** Introspection used by the CLI, the docs and the tests. Not part of the frozen API (additive). */
export interface EngineDebug {
  /** `runed`: the caches whose standard loadouts carry every champion's default rune page (champion mode with a page) */
  exchangeRates(scenario: Scenario, runed?: boolean): {
    GPO: number; GPE: number; meanO: number; meanE: number;
    offense: { stat: StatKey; goldPerPercent: number }[]; defense: { stat: StatKey; goldPerPercent: number }[];
    prices: Record<StatKey, number>; refO: Partial<Record<StatKey, number>>; refE: Partial<Record<StatKey, number>>;
    /** reference gold per point of each stat (attributed; what fit 1 means), gold per point of damage, damage-equivalents per point of health given to an ally */
    ref: Partial<Record<StatKey, number>>; goldPerDamage: number; allyHealWeight: number;
  };
  referenceUsers(itemId: number, scenario: Scenario): string[];
  statUsers(stat: StatKey, scenario: Scenario, runed?: boolean): string[];
  loadout(championId: string, scenario: Scenario, runed?: boolean): { variant: LoadoutVariant; style: string; bag: StatBag;
    /** the loadout's items only (equal to `bag` without runes) */
    templateBag: StatBag; O: number; E: number; rotation: RotationResult; synergyShare: { offense: number; defense: number }; skillOrder: AbilitySlot[] };
}
