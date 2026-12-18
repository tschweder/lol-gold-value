// Acceptance test 10 (SPEC §9): tableRows for all 216 items in under 150 ms after warm-up;
// changing champion re-evaluates in under 300 ms.

import { describe, expect, it } from 'vitest';
import { KIT_SETS, engineFor, findScenario } from './helpers.ts';

const time = <T>(f: () => T): [T, number] => { const t0 = performance.now(); const v = f(); return [v, performance.now() - t0]; };

describe.each(KIT_SETS)('performance on %s kits', async (kits) => {
  const { data, engine } = await engineFor(kits);
  const scenario = findScenario(data.scenarios);
  const champions = ['Karthus', 'Jinx', 'Malphite', 'Riven'];

  it('tableRows: all 216 items, memoised per context, fast after warm-up', () => {
    const [cold] = time(() => engine.tableRows({ scenario }));            // warm-up: builds the scenario caches
    expect(cold).toHaveLength(216);
    const [again, memo] = time(() => engine.tableRows({ scenario }));
    expect(again).toBe(cold);                                             // same array: memoised
    expect(memo).toBeLessThan(150);
    // a context that is not memoised yet, on warm caches
    const [filtered, warm] = time(() => engine.tableRows({ scenario, gradeFilter: ['A', 'B'] }));
    expect(filtered).toHaveLength(216);
    expect(warm).toBeLessThan(150);
  });

  it('changing champion re-evaluates in under 300 ms', () => {
    engine.tableRows({ scenario });
    for (const championId of champions) {
      const [rows, ms] = time(() => engine.tableRows({ scenario, championId }));
      expect(rows).toHaveLength(216);
      expect(ms, championId).toBeLessThan(300);
      expect(engine.tableRows({ scenario, championId })).toBe(rows);
    }
  });

  it('cost-0 items report efficiency as not applicable (null), not 0%', () => {
    const rows = engine.tableRows({ scenario });
    const free = rows.filter((v) => v.cost === 0);
    expect(free.length).toBeGreaterThanOrEqual(6);                        // four trinkets and Kalista's two spears
    for (const v of free) { expect(v.totals.efficiency).toBeNull(); expect(v.totals.genericEfficiency).toBeNull(); expect(v.totals.statEfficiency).toBeNull(); }
    for (const item of data.items.filter((i) => i.cost.total === 0)) expect(item.rankable, item.name).toBe(false);
    expect(engine.valueBuild([], { scenario }).totals.efficiency).toBeNull();
  });

  it('rows are finite numbers and consistent', () => {
    for (const ctx of [{ scenario }, { scenario, championId: 'Karthus' }]) {
      for (const v of engine.tableRows(ctx)) {
        const t = v.totals;
        for (const x of [t.statGold, t.passiveGold, t.totalGold, t.genericTotalGold]) expect(Number.isFinite(x), v.name).toBe(true);
        // efficiency: a finite number, or null (not applicable) exactly when the item costs nothing
        for (const x of [t.efficiency, t.statEfficiency, t.genericEfficiency]) {
          if (v.cost > 0) expect(Number.isFinite(x), v.name).toBe(true); else expect(x, v.name).toBeNull();
        }
        expect(t.totalGold).toBeCloseTo(t.statGold + t.passiveGold, 6);
        expect(t.passiveGold).toBeCloseTo(t.passiveGoldByGrade.A + t.passiveGoldByGrade.B + t.passiveGoldByGrade.C, 6);
        // Values are never negative, except effects the model declares as genuine costs (isCost: Actualizer's doubled
        // mana cost) - and those are never positive.
        const model = data.models.find((m) => m.itemId === v.itemId);
        const costs = new Set((model?.passives ?? []).flatMap((p) => p.effects.filter((e) => e.isCost).map((e) => e.id)));
        let costGold = 0;
        for (const e of v.effects) {
          if (costs.has(e.effectId)) { expect(e.gold, `${v.name} ${e.effectId} (cost)`).toBeLessThanOrEqual(1e-9); costGold += e.gold; }
          else expect(e.gold, `${v.name} ${e.effectId}`).toBeGreaterThanOrEqual(0);
          expect(e.steps.length).toBeGreaterThan(0);
        }
        expect(t.passiveGold - costGold, v.name).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
