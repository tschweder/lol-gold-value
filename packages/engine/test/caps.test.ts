// Stats the sheet caps (crit chance 100%, attack speed 2.5 per second, percent penetration 100%): points over a cap
// are worth exactly 0 g and belong to the item(s) that pushed the sheet over it, in slot order; the points under the
// cap are credited with the usual secant / synergy rule over those points only.

import { describe, expect, it } from 'vitest';
import { CAPPED_STATS, createEngine, statCaps } from '../src/index.ts';
import type { BuildValuation, ChampionKit } from '../src/index.ts';
import { engineFor, findScenario, hasRealKits } from './helpers.ts';

describe('statCaps', () => {
  it('lists the capped stats, with the attack-speed cap at the champion\'s level', () => {
    expect([...CAPPED_STATS]).toEqual(['critChancePercent', 'attackSpeedPercent', 'armorPenPercent', 'magicPenPercent']);
    const kit = { base: { attackSpeed: 0.625, attackSpeedRatio: 0.625, attackSpeedGrowthPercent: 1 } } as ChampionKit;
    // (2.5 − 0.625) ÷ 0.625 = 300% bonus attack speed, less the 17% the champion grows by level 18
    expect(statCaps(kit, 18).attackSpeedPercent).toBeCloseTo(300 - 17, 9);
    expect(statCaps(kit, 1).attackSpeedPercent).toBeCloseTo(300, 9);
    expect(statCaps(kit, 18).critChancePercent).toBe(100);
  });
});

describe.runIf(hasRealKits())('capped stats in builds', async () => {
  // rune-less intent: exact cap arithmetic on item stats (a rune page's attack speed or crit would move the cap point)
  const { data, engine } = await engineFor('real', undefined, { runes: 'none' });
  const full = findScenario(data.scenarios, 'full-bruiser'), late = findScenario(data.scenarios, 'late-bruiser');
  const item = (n: string) => { const it = data.items.find((i) => i.name === n); if (!it) throw new Error(n); return it.id; };
  const crit = (b: BuildValuation, n: string) => b.items.find((v) => v.name === n)!.stats.find((l) => l.stat === 'critChancePercent')!;
  const FOUR = ['Infinity Edge', 'Phantom Dancer', "Lord Dominik's Regards", 'The Collector'];

  it('the fifth crit item\'s 25% is worth nothing, the other four keep their value (the reproduction)', () => {
    const b = engine.valueBuild([...FOUR, 'Navori Flickerblade'].map(item), { scenario: full, championId: 'Jinx' });
    const navori = crit(b, 'Navori Flickerblade');
    expect(navori.gold).toBe(0);
    expect(navori.overCap).toEqual({ wasted: 25, cap: 100, total: 125 });
    expect(b.caps).toEqual([{ stat: 'critChancePercent', total: 125, cap: 100, wasted: 25, wastedOn: [item('Navori Flickerblade')] }]);
    expect(b.warnings).toContain('125% critical strike chance: 25% over the 100% cap is wasted (Navori Flickerblade).');
    // the four under the cap all read the same per-point fit, and it is not diluted by the dead points
    const fits = FOUR.map((n) => crit(b, n).fit);
    for (const f of fits) expect(f).toBeCloseTo(fits[0], 9);
    for (const n of FOUR) { expect(crit(b, n).overCap).toBeUndefined(); expect(crit(b, n).gold).toBeCloseTo(40 * 25 * fits[0], 6); }
    // the breakdown: 125 points, of which 25 wasted; its fit is per point under the cap
    const agg = b.statBreakdown.find((l) => l.stat === 'critChancePercent')!;
    expect(agg.amount).toBe(125);
    expect(agg.overCap!.wasted).toBe(25);
    expect(agg.fit).toBeCloseTo(fits[0], 9);
    expect(agg.gold).toBeCloseTo(4 * 40 * 25 * fits[0], 6);
    // against the four-item build (both judged with no filler, at the late stage): the same per-point value, give or
    // take what Navori's other stats add through synergy
    const b4 = engine.valueBuild(FOUR.map(item), { scenario: late, championId: 'Jinx' });
    const b5 = engine.valueBuild([...FOUR, 'Navori Flickerblade'].map(item), { scenario: late, championId: 'Jinx' });
    expect(b4.caps).toBeUndefined();
    for (const n of FOUR) {
      expect(crit(b5, n).fit / crit(b4, n).fit).toBeGreaterThan(0.95);
      expect(crit(b5, n).fit / crit(b4, n).fit).toBeLessThan(1.2);
    }
  });
  it('slot order decides which item carries the waste', () => {
    const b = engine.valueBuild(['Navori Flickerblade', ...FOUR].map(item), { scenario: full, championId: 'Jinx' });
    expect(crit(b, 'Navori Flickerblade').gold).toBeGreaterThan(0);
    expect(crit(b, 'The Collector').gold).toBe(0);
    expect(b.caps![0].wastedOn).toEqual([item('The Collector')]);
    // the build total does not depend on the order
    const a = engine.valueBuild([...FOUR, 'Navori Flickerblade'].map(item), { scenario: full, championId: 'Jinx' });
    expect(b.totals.totalGold).toBeCloseTo(a.totals.totalGold, 6);
  });
  it('crit granted by a passive counts towards the cap in its slot position (Yun Tal Wildarrows)', () => {
    const last = engine.valueBuild([...FOUR, 'Yun Tal Wildarrows'].map(item), { scenario: full, championId: 'Jinx' });
    const practice = last.items.find((v) => v.name === 'Yun Tal Wildarrows')!.effects.find((e) => e.type === 'stat' && /critical strike/i.test(e.label))!;
    expect(practice.overCap!.cap).toBe(100);
    expect(practice.overCap!.wasted).toBeGreaterThan(0);
    expect(practice.gold).toBeCloseTo(0, 6);                      // all of its crit lands over the cap
    expect(last.caps![0].wastedOn).toEqual([item('Yun Tal Wildarrows')]);
    // first in the build its crit is under the cap, and the last crit item wastes instead
    const first = engine.valueBuild(['Yun Tal Wildarrows', ...FOUR].map(item), { scenario: full, championId: 'Jinx' });
    expect(first.items[0].effects.find((e) => e.effectId === practice.effectId)!.gold).toBeGreaterThan(0);
    expect(crit(first, 'The Collector').overCap!.wasted).toBeGreaterThan(0);
  });
  it('attack speed is capped at 2.5 attacks per second', () => {
    const ids = ["Berserker's Greaves", "Guinsoo's Rageblade", 'Phantom Dancer', 'Navori Flickerblade', "Wit's End", 'Blade of The Ruined King'].map(item);
    const b = engine.valueBuild(ids, { scenario: full, championId: 'KogMaw' });
    const cap = statCaps((data.kits as ChampionKit[]).find((k) => k.id === 'KogMaw')!, 18).attackSpeedPercent;
    const c = b.caps!.find((x) => x.stat === 'attackSpeedPercent')!;
    expect(c.cap).toBeCloseTo(cap, 9);
    expect(c.wasted).toBeCloseTo(c.total - cap, 9);
    expect(c.wastedOn).toEqual([item("Wit's End"), item('Blade of The Ruined King')]);
    const as = (n: string) => b.items.find((v) => v.name === n)!.stats.find((l) => l.stat === 'attackSpeedPercent')!;
    expect(as('Blade of The Ruined King').gold).toBe(0);
    expect(as("Wit's End").overCap!.wasted + as('Blade of The Ruined King').overCap!.wasted).toBeCloseTo(c.wasted, 9);
    expect(b.warnings.some((w) => /attacks per second cap is wasted \(Wit's End, Blade of The Ruined King\)/.test(w))).toBe(true);
  });
  it('a crit item added at 100% crit gains exactly what its other stats and passives give', () => {
    const at100 = FOUR.map(item);                                   // 100% crit, 12 350 g: no filler at the late stage
    const ctx = { scenario: late, championId: 'Jinx' };
    const navori = item('Navori Flickerblade');
    const gained = engine.rankNextItems(at100, ctx, { classes: ['legendary'] }).find((r) => r.itemId === navori)!.goldGained;
    // the same item without its crit chance
    const noCrit = createEngine({ ...data, items: data.items.map((i) => (i.id === navori ? { ...i, stats: Object.fromEntries(Object.entries(i.stats).filter(([k]) => k !== 'critChancePercent')) } : i)) });
    const gainedNoCrit = noCrit.rankNextItems(at100, ctx, { classes: ['legendary'] }).find((r) => r.itemId === navori)!.goldGained;
    expect(gained).toBeCloseTo(gainedNoCrit, 6);
    // and a pure crit item adds nothing at all
    expect(engine.rankNextItems(at100, ctx, { classes: ['basic'] }).find((r) => r.itemId === item('Cloak of Agility'))!.goldGained).toBeCloseTo(0, 6);
  });
  it('the assumed filler is hypothetical: it absorbs any excess itself and never pushes a real item over a cap', () => {
    // Four 25% crit items (12 000 g) at the full stage: 3050 g of filler on the crit template adds 19% crit on the
    // sheet. The player owns exactly 100%: no real item wastes anything, and nothing is reported
    const four = ['Infinity Edge', 'Phantom Dancer', 'Navori Flickerblade', 'Stormrazor'];
    const b = engine.valueBuild(four.map(item), { scenario: full, championId: 'Jinx' });
    expect(b.totals.cost).toBeLessThan(full.baselineGold);
    expect(b.caps).toBeUndefined();
    expect(b.warnings.some((w) => /over the 100% cap/.test(w))).toBe(false);
    const fits = four.map((n) => crit(b, n));
    for (const l of fits) { expect(l.overCap).toBeUndefined(); expect(l.gold).toBeCloseTo(40 * 25 * l.fit, 6); }   // (fits differ only by each item's playstyle weight)
    // a fifth crit item is over the cap on its own account, and only its own excess is reported
    const five = engine.valueBuild([...four, 'The Collector'].map(item), { scenario: full, championId: 'Jinx' });
    expect(five.caps).toEqual([{ stat: 'critChancePercent', total: 125, cap: 100, wasted: 25, wastedOn: [item('The Collector')] }]);
    // the item page (the item on top of the filler): Cloak of Agility's 15% is fully used, although the filler of
    // 14 450 g carries another 90% crit
    const cloak = engine.valueItem(item('Cloak of Agility'), { scenario: full, championId: 'Jinx' });
    expect(cloak.stats[0].overCap).toBeUndefined();
    expect(cloak.stats[0].gold).toBeCloseTo(40 * 15 * cloak.stats[0].fit, 6);
    expect(cloak.stats[0].gold).toBeGreaterThan(500);
    // the per-point fit still sees the cap on the sheet: the filler's own excess is worth nothing to anyone
    expect(cloak.stats[0].fit).toBeLessThan(engine.valueItem(item('Cloak of Agility'), { scenario: findScenario(data.scenarios, 'mid-bruiser'), championId: 'Jinx' }).stats[0].fit * 2);
    // the crit-style standard loadouts carry at most 94% crit (full stage), under the cap at every stage
    for (const S of data.scenarios) for (const k of data.kits as ChampionKit[]) expect(engine.debug.loadout(k.id, S).bag.critChancePercent ?? 0).toBeLessThan(100);
  });
  it('generic mode keeps the wiki\'s numbers: no cap', () => {
    const b = engine.valueBuild([...FOUR, 'Navori Flickerblade'].map(item), { scenario: full });
    expect(b.caps).toBeUndefined();
    expect(b.items[4].stats.find((l) => l.stat === 'critChancePercent')!.gold).toBe(1000);
  });
});
