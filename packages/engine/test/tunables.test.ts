// Acceptance test 9 (SPEC §9): changing any tunable changes only the effects that reference it - or, when the
// tunable belongs to an effect that grants a stat (a `stat` / `statAmp` effect), effects that read the stat sheet:
// an item's own stat grants are on the sheet its other effects are valued on (Manaflow's mana feeds Awe).

import { describe, expect, it } from 'vitest';
import { KIT_SETS, engineFor, findScenario } from './helpers.ts';

describe.each(KIT_SETS)('tunables on %s kits', async (kits) => {
  const { data, engine } = await engineFor(kits);
  const scenario = findScenario(data.scenarios);
  const withTunables = data.models.filter((m) => m.tunables && Object.keys(m.tunables).length);

  it('there are seed models with tunables to test', () => {
    expect(withTunables.length).toBeGreaterThanOrEqual(8);
  });

  it('changing a tunable changes exactly the effects that reference it', () => {
    let changedSomething = 0;
    for (const championId of [undefined, 'Karthus', 'Riven']) {
      for (const model of withTunables) {
        const ctx = { scenario, ...(championId ? { championId } : {}) };
        const before = engine.valueItem(model.itemId, ctx);
        for (const [name, t] of Object.entries(model.tunables!)) {
          const value = t.default === t.max ? t.min : t.max;
          const after = engine.valueItem(model.itemId, { ...ctx, tunables: { [model.itemId]: { [name]: value } } });
          expect(after.effects).toHaveLength(before.effects.length);
          let referenced = 0;
          // does this tunable move a stat on the holder's sheet?
          const grantsStat = before.effects.some((e) => e.tunablesUsed.includes(name) && (e.type === 'stat' || e.type === 'statAmp'));
          // The stat lines do not move - except that a tunable which grants a stat changes the sheet the stat fits are
          // read on (one sheet for the whole item, D1): then the lines keep their stats, amounts and prices and the
          // fits move a little.
          if (!grantsStat) expect(after.stats, `${model.name}.${name}: stat lines`).toEqual(before.stats);
          else {
            expect(after.stats.map((l) => [l.stat, l.amount, l.goldPerPoint]), `${model.name}.${name}: stat lines`).toEqual(before.stats.map((l) => [l.stat, l.amount, l.goldPerPoint]));
            after.stats.forEach((l, i) => expect(Math.abs(l.gold - before.stats[i].gold), `${model.name}.${name}: ${l.stat}`).toBeLessThanOrEqual(0.35 * Math.max(before.stats[i].gold, 1)));
          }
          before.effects.forEach((e, i) => {
            const a = after.effects[i];
            if (e.tunablesUsed.includes(name)) {
              referenced++;
              if (Math.abs(a.gold - e.gold) > 1e-9 || Math.abs(a.genericGold - e.genericGold) > 1e-9) changedSomething++;
            } else if (grantsStat) {
              // may move through the stat sheet, but only by a little and never in kind
              expect(a.effectId).toBe(e.effectId);
              expect(a.tunablesUsed).toEqual(e.tunablesUsed);
              if (e.type === 'utility' || e.type === 'gold' || e.type === 'ignored') expect(a.gold, `${model.name}.${name} must not touch ${e.type} effect ${e.effectId}`).toBe(e.gold);
            } else {
              expect(a, `${model.name}.${name} must not touch effect ${e.effectId}`).toEqual(e);
            }
          });
          expect(referenced, `${model.name}.${name} is referenced by an effect`).toBeGreaterThan(0);
        }
      }
    }
    expect(changedSomething).toBeGreaterThan(10);
  });

  it('a tunable of one item does not touch another item', () => {
    const cleaver = data.items.find((i) => i.name === 'Black Cleaver')!.id;
    const sunfire = data.items.find((i) => i.name === 'Sunfire Aegis')!.id;
    const a = engine.valueItem(sunfire, { scenario });
    const b = engine.valueItem(sunfire, { scenario, tunables: { [cleaver]: { carveShred: 0 } } });
    expect(b).toEqual(a);
  });

  it('values are clamped to the tunable range and unknown names are ignored', () => {
    const sunfire = data.items.find((i) => i.name === 'Sunfire Aegis')!.id;
    const max = engine.valueItem(sunfire, { scenario, tunables: { [sunfire]: { auraUptime: 1 } } });
    const over = engine.valueItem(sunfire, { scenario, tunables: { [sunfire]: { auraUptime: 5 } } });
    expect(over.totals.passiveGold).toBeCloseTo(max.totals.passiveGold, 9);
    const zero = engine.valueItem(sunfire, { scenario, tunables: { [sunfire]: { auraUptime: 0 } } });
    expect(zero.totals.passiveGold).toBe(0);
    const unknown = engine.valueItem(sunfire, { scenario, tunables: { [sunfire]: { nope: 3 } } });
    expect(unknown.totals).toEqual(engine.valueItem(sunfire, { scenario }).totals);
  });
});
