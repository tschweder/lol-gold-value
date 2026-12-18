// Acceptance tests 6 and 7 (SPEC §9) and the other build-level rules of §6.5.

import { describe, expect, it } from 'vitest';
import type { ItemModel } from '../src/index.ts';
import { KIT_SETS, appData, engineFor, findScenario } from './helpers.ts';

describe.each(KIT_SETS)('builds on %s kits', async (kits) => {
  // rune-less intent: build arithmetic and suppression (runes are tested in runes.test.ts)
  const { data, engine } = await engineFor(kits, undefined, { runes: 'none' });
  const scenario = findScenario(data.scenarios);
  const byName = (n: string) => { const it = data.items.find((i) => i.name === n); if (!it) throw new Error(n); return it.id; };

  it('6. crit chance beyond 100% in a build is worth 0', () => {
    // five crit items that can be owned together (only one Last Whisper item: Mortal Reminder is left out)
    const crit25 = data.items.filter((i) => i.class === 'legendary' && i.purchasable && i.stats.critChancePercent === 25 && i.name !== 'Mortal Reminder').slice(0, 5).map((i) => i.id);
    expect(crit25).toHaveLength(5);
    expect(engine.valueBuild(crit25, { scenario: findScenario(data.scenarios, 'late-bruiser'), championId: 'Jinx' }).suppressed).toEqual([]);
    const cloak = byName('Cloak of Agility');          // 15% crit and nothing else
    // five legendaries: the late-game preset is the one whose gold budget this build fits
    const late = findScenario(data.scenarios, 'late-bruiser');
    const ctx = { scenario: late, championId: 'Jinx' };
    const capped = engine.valueBuild(crit25, ctx);                 // 125% crit chance on paper
    const more = engine.valueBuild([...crit25, cloak], ctx);       // 140% on paper
    expect(capped.stats.critChancePercent).toBe(100);
    expect(more.stats.critChancePercent).toBe(100);                // the sheet is capped
    // the extra 15% adds nothing to the build ...
    expect(more.totals.totalGold - capped.totals.totalGold).toBeCloseTo(0, 6);
    const critGold = (b: typeof capped) => b.statBreakdown.find((l) => l.stat === 'critChancePercent')!.gold;
    expect(critGold(more)).toBeCloseTo(critGold(capped), 6);
    expect(critGold(capped)).toBeGreaterThan(0);
    // ... and 125% is worth exactly what 100% is worth: four crit items + a crit-free copy of the fifth item's other stats
    // would be equal; simpler check: the crit block of 4 items (100%) equals the crit block of 5 items (125%) per point × 100/125
    // ... and rankNextItems says so, also when the build is still at exactly 100%
    const ranked = engine.rankNextItems(crit25, ctx, { classes: ['basic'] });
    expect(ranked.find((r) => r.itemId === cloak)!.goldGained).toBeCloseTo(0, 6);
    const ranked100 = engine.rankNextItems(crit25.slice(0, 4), ctx, { classes: ['basic'] });
    expect(ranked100.find((r) => r.itemId === cloak)!.goldGained).toBeCloseTo(0, 6);
    // below the cap the same cloak is worth something
    const below = engine.rankNextItems(crit25.slice(0, 2), ctx, { classes: ['basic'] });
    expect(below.find((r) => r.itemId === cloak)!.goldGained).toBeGreaterThan(100);
    // the wiki-style number keeps counting it
    expect(engine.valueBuild([...crit25, cloak], { scenario: late }).totals.totalGold - engine.valueBuild(crit25, { scenario: late }).totals.totalGold).toBeCloseTo(600, 6);
  });

  it('7. two items sharing a unique group: the passive counts once and `suppressed` lists the other', async () => {
    // Two cheap items that can be owned together, given the same unique passive by test models.
    const base = await appData(kits);
    const a = byName('Long Sword'), b = byName('Dagger');
    const passive = (itemId: number): ItemModel => ({
      itemId, name: `test ${itemId}`, reviewedPatch: '16.23.1', textHash: base.items.find((i) => i.id === itemId)!.textHash,
      passives: [{ ref: `${itemId}#0`, name: 'Test Burn', kind: 'passive', uniqueGroup: 'TestBurn',
        effects: [{ id: 'burn', label: 'burn', grade: 'B', type: 'damage', damageType: 'true', amount: { base: 100 }, trigger: { kind: 'oncePerFight' } }] }],
    });
    const { engine: e2 } = await engineFor(kits, [...base.models.filter((m) => m.itemId !== a && m.itemId !== b), passive(a), passive(b)], { runes: 'none' });
    for (const ctx of [{ scenario }, { scenario, championId: 'Riven' }]) {
      const alone = e2.valueBuild([a], ctx);
      const both = e2.valueBuild([a, b], ctx);
      expect(alone.suppressed).toEqual([]);
      expect(both.suppressed).toEqual([{ itemId: b, passiveRef: `${b}#0`, reason: 'TestBurn does not stack: it is already provided by Long Sword' }]);
      const goldA = both.items[0].effects[0], goldB = both.items[1].effects[0];
      expect(goldA.gold).toBeGreaterThan(0);
      expect(goldA.suppressedBy).toBeUndefined();
      expect(goldB.gold).toBe(0);
      expect(goldB.genericGold).toBe(0);
      expect(goldB.suppressedBy).toMatch(/TestBurn/);
      expect(both.items[1].totals.passiveGold).toBe(0);
      // order decides who keeps the passive
      const swapped = e2.valueBuild([b, a], ctx);
      expect(swapped.suppressed[0].itemId).toBe(a);
    }
  });

  it('item limit groups: Sheen and Trinity Force cannot be owned together', () => {
    const sheen = byName('Sheen'), trinity = byName('Trinity Force');
    const b = engine.valueBuild([trinity, sheen], { scenario, championId: 'Riven' });
    expect(b.suppressed.map((s) => s.itemId)).toEqual([sheen]);
    // the reason is in player language: the name of the limit, not the game's group id
    expect(b.suppressed[0].reason).toMatch(/cannot be owned together with Trinity Force: only one Spellblade \(Sheen\) item/);
    expect(b.warnings.some((w) => /Sheen/.test(w) && /not counted/.test(w))).toBe(true);
    // an item the build cannot hold is worth nothing: neither its passives nor its stats count (release-fixlist D7)
    expect(b.items[1].notOwnable).toMatch(/Trinity Force/);
    expect(b.items[1].totals.passiveGold).toBe(0);
    expect(b.items[1].totals.statGold).toBe(0);
    expect(b.items[1].totals.totalGold).toBe(0);
    expect(b.totals.totalGold).toBeCloseTo(b.items[0].totals.totalGold, 9);
    expect(b.stats.bonusAttackDamage).toBe(data.items.find((i) => i.id === trinity)!.stats.attackDamage);       // Sheen's stats are not on the sheet
    expect(b.totals.cost).toBe(data.items.find((i) => i.id === trinity)!.cost.total);        // nor does its cost: the shop would not sell it
    // two copies of the same legendary: the second one is not counted, in generic mode too
    const twice = engine.valueBuild([trinity, trinity], { scenario });
    expect(twice.suppressed.every((s) => s.itemId === trinity)).toBe(true);
    expect(twice.suppressed.length).toBeGreaterThan(0);
    expect(twice.items[1].notOwnable).toMatch(/only one Trinity Force/);
    expect(twice.items[1].totals.totalGold).toBe(0);
    expect(twice.totals.totalGold).toBeCloseTo(engine.valueItem(trinity, { scenario }).totals.totalGold, 6);
    // a seventh item does not fit the six slots
    const seven = ['Trinity Force', 'Black Cleaver', "Sterak's Gage", "Death's Dance", 'Eclipse', 'Plated Steelcaps', 'Sundered Sky'].map(byName);
    for (const ctx of [{ scenario }, { scenario, championId: 'Riven' }]) {
      const full = engine.valueBuild(seven, ctx);
      expect(full.items[6].notOwnable).toMatch(/a build holds 6 items/);
      expect(full.items[6].totals.totalGold).toBe(0);
      expect(full.items.slice(0, 6).every((v) => v.notOwnable === undefined && v.totals.totalGold > 0)).toBe(true);
      expect(full.warnings.some((w) => /Sundered Sky/.test(w))).toBe(true);
      expect(engine.rankNextItems(seven.slice(0, 6), ctx)).toEqual([]);
    }
    // rankNextItems never proposes an item the build cannot hold
    const ranked = engine.rankNextItems([trinity], { scenario, championId: 'Riven' });
    expect(ranked.some((r) => r.itemId === sheen || r.itemId === trinity)).toBe(false);
  });

  it('amplifiers work on the real build stats', () => {
    const rabadon = byName("Rabadon's Deathcap"), rod = byName('Needlessly Large Rod');
    const amp = (b: ReturnType<typeof engine.valueBuild>) => b.items[0].effects.find((e) => e.type === 'statAmp')!;
    const scenarioLate = findScenario(data.scenarios, 'late-bruiser');
    const ctx = { scenario: scenarioLate, championId: 'Karthus' };
    const alone = engine.valueBuild([rabadon], ctx);
    const withRod = engine.valueBuild([rabadon, rod], ctx);
    // 30% of total AP: the sheet shows it, and more AP in the build means a bigger amplifier
    expect(withRod.stats.abilityPower).toBeCloseTo((130 + (data.items.find((i) => i.id === rod)!.stats.abilityPower ?? 0)) * 1.3, 6);
    expect(alone.stats.abilityPower).toBeCloseTo(130 * 1.3, 6);
    expect(amp(alone).gold).toBeGreaterThan(0);
  });

  it('a build reports cost, value per slot and a stat sheet', () => {
    const ids = [byName('Kraken Slayer'), byName('Black Cleaver'), byName('Plated Steelcaps')];
    const b = engine.valueBuild(ids, { scenario, championId: 'Riven' });
    expect(b.items).toHaveLength(3);
    expect(b.totals.cost).toBe(3000 + 3000 + 1200);
    expect(b.totals.totalGold).toBeCloseTo(b.items.reduce((s, v) => s + v.totals.totalGold, 0), 6);
    expect(b.totals.valuePerSlot).toBeCloseTo(b.totals.totalGold / 3, 6);
    expect(b.totals.efficiency).toBeCloseTo(b.totals.totalGold / b.totals.cost, 9);
    expect(b.stats.bonusAttackDamage).toBe(90);
    expect(b.stats.armor).toBeGreaterThan(25);
    expect(b.statBreakdown.find((l) => l.stat === 'attackDamage')!.amount).toBe(90);
    // generic build = sum of the generic item rows
    const g = engine.valueBuild(ids, { scenario });
    expect(g.totals.totalGold).toBeCloseTo(ids.reduce((s, id) => s + engine.valueItem(id, { scenario }).totals.totalGold, 0), 6);
    expect(g.stats.attackDamage).toBe(90);
    expect(engine.valueBuild([], { scenario, championId: 'Riven' }).totals.totalGold).toBe(0);
  });

  it('rankNextItems = valueBuild(build + item) − valueBuild(build)', () => {
    // A build that already uses the scenario's gold: the identity is exact.
    const build = [byName('Kraken Slayer'), byName('Black Cleaver'), byName('Plated Steelcaps')];     // 7200 g ≥ 6350 g
    const ctx = { scenario, championId: 'Jinx' };
    const base = engine.valueBuild(build, ctx).totals.totalGold;
    const ranked = engine.rankNextItems(build, ctx, { limit: 8, classes: ['legendary'] });
    expect(ranked).toHaveLength(8);
    for (let i = 1; i < ranked.length; i++) expect(ranked[i - 1].goldGained).toBeGreaterThanOrEqual(ranked[i].goldGained);
    for (const r of ranked.slice(0, 3)) {
      expect(r.goldGained).toBeCloseTo(engine.valueBuild([...build, r.itemId], ctx).totals.totalGold - base, 6);
      expect(r.goldPerGold).toBeCloseTo(r.goldGained / r.valuation.cost, 9);
      expect(data.items.find((i) => i.id === r.itemId)!.class).toBe('legendary');
    }
    // A cheaper build: the build after the purchase is valued exactly as valueBuild values it; the "before" side
    // is the old build in that same context (same assumed rest-of-budget loadout).
    const small = [byName('Kraken Slayer')];
    for (const r of engine.rankNextItems(small, ctx, { limit: 3, classes: ['legendary'] })) {
      const after = engine.valueBuild([...small, r.itemId], ctx);
      expect(r.goldGained).toBeGreaterThan(0);
      expect(r.valuation).toEqual(after.items[after.items.length - 1]);
      expect(r.goldGained).toBeLessThanOrEqual(after.totals.totalGold);
    }
    // generic mode: plain sums
    const g = engine.rankNextItems(small, { scenario }, { limit: 2 });
    expect(g[0].goldGained).toBeCloseTo(engine.valueItem(g[0].itemId, { scenario }).totals.totalGold, 6);
  });

  it('stat fit in a build stays inside the [0, 2.5] clamp; cross-channel value is reported in the note', () => {
    const builds: [string, string[]][] = [
      ['Jinx', ['Kraken Slayer', 'Infinity Edge', 'Phantom Dancer', "Lord Dominik's Regards", 'Bloodthirster', "Berserker's Greaves"]],
      ['Karthus', ["Liandry's Torment", 'Malignance', "Rabadon's Deathcap", 'Void Staff', "Zhonya's Hourglass", "Sorcerer's Shoes"]],
      ['Malphite', ['Sunfire Aegis', 'Thornmail', 'Kaenic Rookern', "Jak'Sho, The Protean", 'Frozen Heart', 'Plated Steelcaps']],
      ['Riven', ['Black Cleaver', "Sterak's Gage", "Death's Dance", 'Eclipse', 'Sundered Sky', 'Plated Steelcaps']],
    ];
    for (const s of data.scenarios) {
      for (const [championId, names] of builds) {
        const b = engine.valueBuild(names.map(byName), { scenario: s, championId });
        for (const l of [...b.statBreakdown, ...b.items.flatMap((v) => v.stats)]) {
          expect(l.fit, `${s.id} ${championId} ${l.stat}`).toBeGreaterThanOrEqual(0);
          expect(l.fit, `${s.id} ${championId} ${l.stat}`).toBeLessThanOrEqual(2.5);
          const cross = l.gold - l.goldPerPoint * l.amount * l.fit;
          expect(cross).toBeGreaterThanOrEqual(-1e-6);
          if (cross > 0.5) expect(l.note, `${championId} ${l.stat}`).toMatch(/cross-channel/);
        }
        // The stat fit is one number per build; an item's line differs from it only by the playstyle weights of that
        // item (D3: at most 1, by how far the champion's playstyle is from that of the item's buyers). With the
        // neutral playstyle every item shows the same fit for the same stat and the breakdown repeats it.
        const neutral = engine.valueBuild(names.map(byName), { scenario: s, championId, offenseShare: 'neutral' });
        for (const agg of neutral.statBreakdown) for (const v of neutral.items) for (const l of v.stats) if (l.stat === agg.stat) expect(l.fit).toBeCloseTo(agg.fit, 9);
        for (const agg of b.statBreakdown) {
          const base = neutral.statBreakdown.find((l) => l.stat === agg.stat)!;
          expect(agg.fit).toBeLessThanOrEqual(base.fit + 1e-9);
          expect(agg.gold).toBeCloseTo(b.items.reduce((sum, v) => sum + v.stats.filter((l) => l.stat === agg.stat).reduce((x, l) => x + l.gold, 0), 0), 6);
          for (const v of b.items) for (const l of v.stats) if (l.stat === agg.stat) expect(l.fit).toBeLessThanOrEqual(base.fit + 1e-9);
        }
      }
    }
  });

  it('a build near the preset\'s budget is judged like the champion\'s standard loadout; a build far over it is flagged', () => {
    // Four legendaries and boots (13 550 g) in the late-game preset (12 150 g): the stats are the ones the crit
    // template holds, so their fits are close to the champion's fits at its standard loadout (D1: one rule for both).
    const late = findScenario(data.scenarios, 'late-bruiser');
    const ids = ['Kraken Slayer', "Runaan's Hurricane", 'Infinity Edge', "Lord Dominik's Regards", "Berserker's Greaves"].map(byName);
    const jinx = engine.valueBuild(ids, { scenario: late, championId: 'Jinx' });
    const profile = engine.championProfile('Jinx', late);
    for (const stat of ['attackDamage', 'attackSpeedPercent'] as const) {
      const line = jinx.statBreakdown.find((l) => l.stat === stat)!;
      expect(line.fit / profile.statFit[stat]!.fit, stat).toBeGreaterThan(0.75);
      expect(line.fit / profile.statFit[stat]!.fit, stat).toBeLessThan(1.33);
    }
    const statGold = jinx.items.reduce((s, v) => s + v.totals.statGold, 0);
    expect(statGold / jinx.totals.cost).toBeGreaterThan(0.5);
    expect(jinx.warnings.some((w) => /pick a later preset/.test(w))).toBe(false);
    // in a preset whose budget is far below the build's cost the engine says so
    const six = ['Kraken Slayer', 'Infinity Edge', 'Phantom Dancer', "Lord Dominik's Regards", 'Bloodthirster', "Berserker's Greaves"].map(byName);
    const mid = engine.valueBuild(six, { scenario, championId: 'Jinx' });
    expect(mid.warnings.some((w) => /pick a later preset/.test(w))).toBe(true);
  });

  it('stats that multiply each other are not each credited with the whole synergy', async () => {
    // AD, attack speed, crit chance and crit damage multiply. Valued one at a time ("what would the build lose without
    // it") they would sum to more than the build's stats give together; the engine scales the claims so that together
    // they claim exactly the joint gain (D1: pooled attribution).
    const base = await appData(kits);
    const { createEngine, rotate } = await import('../src/index.ts');
    const late = findScenario(base.scenarios, 'late-bruiser');
    const ids = ['Infinity Edge', 'Phantom Dancer', "Berserker's Greaves", 'Kraken Slayer', "Lord Dominik's Regards"].map(byName);
    const e = createEngine({ ...base, models: [], runes: undefined, runeModels: undefined, runePages: undefined }) as typeof engine;       // stats only, no rune page
    const b = e.valueBuild(ids, { scenario: late, championId: 'Jinx', offenseShare: 'neutral' });
    expect(b.totals.cost).toBeGreaterThan(late.baselineGold);                // no filler: the sheet is the build
    const kit = base.kits.find((k) => k.id === 'Jinx')!;
    const own: Record<string, number> = {};
    for (const id of ids) for (const [k, v] of Object.entries(base.items.find((i) => i.id === id)!.stats)) own[k] = (own[k] ?? 0) + (v as number);
    const x = e.debug.exchangeRates(late), lo = e.debug.loadout('Jinx', late);
    const mods = { utilityRef: lo.rotation.O - lo.rotation.utility, allyHealWeight: x.allyHealWeight, skillOrder: lo.skillOrder };
    const full = rotate(kit, late.level, own, late, mods), bare = rotate(kit, late.level, {}, late, mods);
    // what the build's stats give together, in gold at the preset's exchange rates (per 1% of the typical champion's output)
    const joint = (full.O - bare.O) / x.meanO * 100 * x.GPO + (full.E - bare.E) / x.meanE * 100 * x.GPE;
    // What the stat lines claim. A fit is the champion's attributed gold per point ÷ the reference (x.ref: the same
    // attribution on the stat's typical buyers), so fit × reference × amount is the claim in gold at the exchange rates.
    // (Move speed is priced as utility, outside the fight model. A line's displayed gold is fit × wiki price × amount:
    // the wiki price is what the typical buyer's claim is called.)
    let claimed = 0, oneAtATime = 0;
    const stats = new Set<string>([...b.statBreakdown.map((l) => l.stat as string), 'critDamagePercent']);
    stats.delete('moveSpeedFlat'); stats.delete('moveSpeedPercent');
    for (const stat of stats) {
      const fit = e.valueBuild(ids, { scenario: late, championId: 'Jinx', offenseShare: 'neutral' }).statBreakdown.find((l) => l.stat === stat)?.fit
        ?? b.items.flatMap((v) => v.effects).find((ef) => ef.effectId === stat)!.gold / (x.prices[stat as keyof typeof x.prices] * own[stat]);
      expect(fit).toBeLessThan(2.5);                                         // no clamp in play
      claimed += fit * (x.ref[stat as keyof typeof x.ref] ?? 0) * own[stat];
      const without = rotate(kit, late.level, { ...own, [stat]: 0 }, late, mods);
      oneAtATime += (full.O - without.O) / x.meanO * 100 * x.GPO + (full.E - without.E) / x.meanE * 100 * x.GPE;
    }
    expect(oneAtATime).toBeGreaterThan(joint * 1.1);                         // the synergy is real ...
    expect(claimed).toBeLessThanOrEqual(joint * 1.001);                      // ... and is not counted once per stat
    expect(claimed).toBeGreaterThan(joint * 0.95);                           // together they claim exactly the joint gain
  });

  it('rankNextItems over every candidate stays interactive on a full build', () => {
    const ids = ['Kraken Slayer', 'Infinity Edge', 'Phantom Dancer', "Lord Dominik's Regards", 'Bloodthirster'].map(byName);
    const ctx = { scenario: findScenario(data.scenarios, 'late-bruiser'), championId: 'Jinx' };
    engine.tableRows({ scenario: ctx.scenario });                           // the table has been shown: caches are warm
    const t0 = performance.now();
    const ranked = engine.rankNextItems(ids, ctx, { limit: 999 });
    const ms = performance.now() - t0;
    expect(ranked.length).toBeGreaterThan(120);
    expect(ms).toBeLessThan(300);
  });

  it('grade filter only changes the totals', () => {
    const zhonya = byName("Zhonya's Hourglass");
    const all = engine.valueItem(zhonya, { scenario });
    const ab = engine.valueItem(zhonya, { scenario, gradeFilter: ['A', 'B'] });
    expect(all.totals.passiveGoldByGrade.C).toBeGreaterThan(0);
    expect(ab.totals.passiveGoldByGrade).toEqual(all.totals.passiveGoldByGrade);
    expect(ab.totals.totalGold).toBeCloseTo(all.totals.totalGold - all.totals.passiveGoldByGrade.C, 6);
    expect(ab.effects).toEqual(all.effects);
  });

  it('errors are explicit', () => {
    expect(() => engine.valueItem(-1, { scenario })).toThrow(/Unknown item/);
    expect(() => engine.valueItem(1001, { scenario, championId: 'Nobody' })).toThrow(/Unknown champion/);
  });
});
