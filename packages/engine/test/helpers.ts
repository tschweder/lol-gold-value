import fs from 'node:fs';
import path from 'node:path';
import { createEngine } from '../src/index.ts';
import type { AppData, ChampionKit, AbilityKit, EngineDebug, Scenario, StatKey, ItemModel, EvalPoint } from '../src/index.ts';
import { rotate } from '../src/index.ts';
import type { StatBag } from '../src/index.ts';
import { DATA_PATHS, REPO_ROOT, findScenario, hasRealKits, loadAppData } from '../node/load-data.ts';

export { REPO_ROOT, findScenario, hasRealKits };
export type DebugEngine = ReturnType<typeof createEngine> & { debug: EngineDebug };

export function readJson<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8')) as T;
}

const cache = new Map<string, Promise<AppData & { kitsSource: 'real' | 'fixture' }>>();
export function appData(kits: 'fixture' | 'real' = 'fixture') {
  let p = cache.get(kits);
  if (!p) { p = loadAppData({ kits }); cache.set(kits, p); }
  return p;
}

/**
 * `opts.runes: 'none'` (rune round 2): an engine without rune data, so champion mode values every build with no rune
 * page - the same as passing `runes: 'none'` in every request. For tests whose intent is rune-less (hand-computed
 * damage, caps, build arithmetic); calibration tests run with the default pages.
 */
export async function engineFor(kits: 'fixture' | 'real' = 'fixture', models?: ItemModel[], opts: { runes?: 'none' } = {}): Promise<{ data: AppData; engine: DebugEngine }> {
  const base0 = await appData(kits);
  const base: AppData = opts.runes === 'none' ? { ...base0, runes: undefined, runeModels: undefined, runePages: undefined } : base0;
  const data: AppData = models ? { ...base, models } : base;
  return { data, engine: createEngine(data) as DebugEngine };
}

/** Kit sets every champion-level acceptance test runs against: always the fixture, plus the generated kits when present. */
export const KIT_SETS: ('fixture' | 'real')[] = fs.existsSync(DATA_PATHS.kits) ? ['fixture', 'real'] : ['fixture'];

// ---------------------------------------------------------------- a hand-computable champion

const noAbility = (slot: AbilityKit['slot']): AbilityKit => ({ slot, name: `none-${slot}`, maxRank: 0, cooldown: [10], cost: [0], costType: 'none', isToggle: false, targeting: 'single', parts: [] });

/**
 * "Testa": every number is round and nothing scales with level.
 *   100 AD, 1.0 attack speed, attacking 50% of the fight  -> 5 attacks in a 10 s fight
 *   1000 base health, 100 armor, 100 magic resist, 300 move speed, no mana
 *   no abilities unless a test adds them
 */
export function testKit(over: Partial<ChampionKit> = {}, abilities: Partial<ChampionKit['abilities']> = {}): ChampionKit {
  return {
    id: 'Testa', key: 9999, name: 'Testa', tags: ['Fighter'], archetype: 'fighter', adaptive: 'physical',
    attackType: 'melee', attackRange: 125, resource: 'None', usesMana: false,
    base: {
      health: [1000, 0], mana: [0, 0], armor: [100, 0], magicResist: [100, 0], attackDamage: [100, 0],
      attackSpeed: 1, attackSpeedRatio: 1, attackSpeedGrowthPercent: 0, healthRegen: [0, 0], manaRegen: [0, 0], moveSpeed: 300,
    },
    autoUptime: 0.5,
    abilities: { Q: noAbility('Q'), W: noAbility('W'), E: noAbility('E'), R: noAbility('R'), ...abilities },
    parseQuality: 'full', overridesApplied: [], icon: 'Testa.png',
    ...over,
  };
}

/** Target: 2000 health, 100 armor, 100 magic resist (both halve damage); 2 enemies in area effects; 2 allies. */
export const TEST_SCENARIO: Scenario = {
  id: 'test', label: 'Test', level: 6, fightDuration: 10, fightInterval: 90, minutesHeld: 15,
  target: { maxHealth: 2000, armor: 100, magicResist: 100, avgHealthPercent: 50 },
  targetsHit: 2, alliesAffected: 2, incoming: { physical: 0.5, magic: 0.5, true: 0 }, baselineGold: 0,
};

export const TEST_PRICES: Partial<Record<StatKey, number>> = {
  attackDamage: 35, abilityPower: 20, health: 2.5, mana: 1, moveSpeedFlat: 12, attackSpeedPercent: 25, onHitDamage: 20, ultimateHaste: 10,
};

/**
 * Evaluation point with round exchange rates: reference offense 1000, reference effective health 4000,
 * GPO 100 g per 1% offense, GPE 50 g per 1% effective health, stat fit 1, a typical ally with 2000 fight health.
 */
export function testPoint(kit: ChampionKit, bag: StatBag = {}, S: Scenario = TEST_SCENARIO, over: Partial<EvalPoint> = {}): EvalPoint {
  return {
    kit, S, bag, preAmpBag: bag, r: rotate(kit, S.level, bag, S),
    O0: 1000, E0: 4000, GPO: 100, GPE: 50, ally: { rawHealth: 2000 },
    statGold: (stat, amount) => ({ gold: (TEST_PRICES[stat] ?? 0) * amount, fit: 1, price: TEST_PRICES[stat] ?? 0, cross: 0 }),
    price: (stat) => TEST_PRICES[stat] ?? 0,
    tunables: undefined, tunableValues: undefined,
    ...over,
  };
}
