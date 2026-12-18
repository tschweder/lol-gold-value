// Runes and stat shards (docs/SPEC-runes.md §2): page legality, the stat sheet (shards, level-scaled values, adaptive
// force), valuation (runes are free: shown separately, items valued with the page; generic mode rune-less), the damage
// calculator's rune procs and keystone combo handling (hand-computed on the round-number champion "Testa"), and the
// match analysis (the real page from participant.perks, measured var values reconciled).
//
// Rune data and encodings here are the frozen test fixtures (fixtures/runes.fixture.json, fixtures/rune-models.fixture.ts);
// the real encodings (packages/models/src/runes) are checked by "every rune model evaluates" when present.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createEngine, runePageFromPerks, runePageProblems } from '../src/index.ts';
import type { AppData, DamageReport, EngineDebug, MatchAnalysis, RunePage } from '../src/index.ts';
import { loadRuneData, loadRuneModels, loadRunePages } from '../node/load-data.ts';
import { REPO_ROOT, appData, findScenario, hasRealKits, testKit } from './helpers.ts';
import { RUNE_FIXTURE, RUNE_MODELS_FIXTURE } from './fixtures/rune-models.fixture.ts';

type DebugEngine = ReturnType<typeof createEngine> & { debug: EngineDebug };
const TYPES = ['physical', 'magic', 'true'] as const;

/** A legal page built from the fixture trees: Domination (Electrocute) + Precision, shards AS / adaptive / health. */
const PAGE: RunePage = { primaryStyle: 8100, subStyle: 8000, perks: [8112, 8126, 8140, 8135, 9104, 8017], shards: [5005, 5008, 5011] };

async function fixtureData(over: Partial<AppData> = {}): Promise<AppData> {
  const base = await appData('fixture');
  return { ...base, kits: [...base.kits, testKit(), testKit({ id: 'Testm', key: 9998, name: 'Testm', adaptive: 'magic' })], runes: RUNE_FIXTURE, runeModels: RUNE_MODELS_FIXTURE, runePages: undefined, ...over };
}

describe('rune page legality (runePageProblems)', () => {
  it('a legal page has no problems; the default pages of rune-pages.json are all legal', () => {
    expect(runePageProblems(PAGE, RUNE_FIXTURE)).toEqual([]);
    const pages = loadRunePages(), data = loadRuneData();
    if (pages && data) for (const [champ, p] of Object.entries(pages)) expect(runePageProblems(p, data), champ).toEqual([]);
  });
  it('every rule is checked and named', () => {
    const bad = (over: Partial<RunePage>) => runePageProblems({ ...PAGE, ...over }, RUNE_FIXTURE);
    expect(bad({ perks: [8126, 8126, 8140, 8135, 9104, 8017] })[0]).toMatch(/not a keystone of Domination/);
    expect(bad({ perks: [8112, 8126, 8139, 8135, 9104, 8017] })).toContain('two primary runes from row 1 of Domination');
    expect(bad({ perks: [8112, 8126, 8140, 8135, 9104, 9105] })).toContain('the two secondary runes must come from different rows of Precision');
    expect(bad({ perks: [8112, 8126, 8140, 8135, 8010, 8017] })[0]).toMatch(/Conqueror is not a rune of Precision \(rows 1-3; no keystone/);
    expect(bad({ subStyle: 8100 })).toContain('the secondary tree must differ from the primary tree');
    expect(bad({ shards: [5011, 5008, 5005] }).length).toBe(2);       // health is not an offense shard, attack speed not a defense one
    expect(bad({ perks: [8112, 8126] })[0]).toMatch(/has 2/);
    expect(bad({ shards: [5005] })).toContain('a page has 3 stat shards; this one has 1');
    expect(bad({ primaryStyle: 1 })[0]).toMatch(/primary tree 1 is not a rune tree/);
  });
  it('the page and the end-of-game values are read from a Riot participant (fixture NA1_5625991781, Shen)', () => {
    const m = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data/fixtures/riot/NA1_5625991781.match.json'), 'utf8'));
    const shen = m.info.participants.find((p: { championName: string }) => p.championName === 'Shen');
    const got = runePageFromPerks(shen.perks)!;
    expect(got.page).toEqual({ primaryStyle: 8400, subStyle: 8300, perks: [8437, 8401, 8444, 8451, 8345, 8410], shards: [5005, 5001, 5001] });
    expect(got.vars.get(8437)).toEqual([795, 420, 0]);
    expect(runePageFromPerks(undefined)).toBeUndefined();
  });
});

describe('runes on the stat sheet and in the valuation', async () => {
  const data = await fixtureData();
  const engine = createEngine(data) as DebugEngine;
  const S = findScenario(data.scenarios, 'mid-bruiser');
  const calc = (championId: string, level: number, runes: RunePage | 'none', itemIds: number[] = []) =>
    engine.damageCalc({ championId, level, itemIds, runes, crit: 'none', target: { maxHealth: 2000, armor: 100, magicResist: 100 } });
  const item = (name: string) => data.items.find((i) => i.name === name)!.id;

  it('shards change the sheet exactly: +10% attack speed, 9 adaptive force, +65 health', () => {
    const none = calc('Testa', 1, 'none').stats, page = calc('Testa', 1, PAGE).stats;
    // Testa has no bonus attack damage and no ability power: a tie, resolved by its adaptive type (physical): 9 × 0.6
    expect(page.attackDamage - none.attackDamage).toBeCloseTo(5.4, 9);
    expect(page.abilityPower - none.abilityPower).toBeCloseTo(0, 9);
    expect(page.health - none.health).toBeCloseTo(65, 9);
    // attack speed ratio 1: 1.0 attacks per second + 10% of it
    expect(page.attackSpeed - none.attackSpeed).toBeCloseTo(0.1, 9);
  });
  it('level-scaled values use the holder\'s level: health scaling 10-180 gives 70 at level 7', () => {
    const p: RunePage = { ...PAGE, shards: [5005, 5001, 5011] };
    const lvl = (l: number) => calc('Testa', l, p).stats.health - calc('Testa', l, 'none').stats.health - 65;
    expect(lvl(1)).toBeCloseTo(10, 9);
    expect(lvl(7)).toBeCloseTo(70, 9);
    expect(lvl(18)).toBeCloseTo(180, 9);
  });
  it('adaptive force resolves correctly: ties by the champion\'s adaptive type, otherwise to the larger of bonus AD and AP', () => {
    const magic = calc('Testm', 1, PAGE).stats, none = calc('Testm', 1, 'none').stats;
    expect(magic.abilityPower - none.abilityPower).toBeCloseTo(9, 9);
    expect(magic.attackDamage - none.attackDamage).toBeCloseTo(0, 9);
    // a physical champion holding ability power (Amplifying Tome) gets ability power
    const tome = calc('Testa', 1, PAGE, [item('Amplifying Tome')]).stats, tome0 = calc('Testa', 1, 'none', [item('Amplifying Tome')]).stats;
    expect(tome.abilityPower - tome0.abilityPower).toBeCloseTo(9, 9);
    expect(tome.attackDamage - tome0.attackDamage).toBeCloseTo(0, 9);
  });

  it('runes are free: shown separately with their gold equivalent; efficiency stays items ÷ item cost; items are valued WITH the page', () => {
    const build = [item("Rabadon's Deathcap")];
    const apPage: RunePage = { primaryStyle: 8100, subStyle: 8000, perks: [8112, 8126, 8140, 8135, 9104, 8017], shards: [5008, 5008, 5011] };
    const ctx = { scenario: S, championId: 'Karthus' };
    const without = engine.valueBuild(build, { ...ctx, runes: 'none' });
    const withRunes = engine.valueBuild(build, { ...ctx, runes: apPage });
    expect(without.runes).toBeUndefined();
    expect(without.totals.runeGold).toBe(0);
    expect(withRunes.runes!.map((r) => r.runeId)).toEqual([...apPage.perks, ...apPage.shards]);
    expect(withRunes.totals.runeGold).toBeCloseTo(withRunes.runes!.reduce((t, r) => t + r.gold, 0), 9);
    expect(withRunes.totals.runeGold).toBeGreaterThan(0);
    expect(withRunes.totals.efficiency).toBeCloseTo(withRunes.totals.totalGold / withRunes.totals.cost, 12);
    // runes with no encoding count nothing and are named
    expect(withRunes.runes!.find((r) => r.runeId === 8126)!.gold).toBe(0);
    expect(withRunes.warnings.some((w) => /No model yet for .*Rune 8126/.test(w))).toBe(true);      // not even a record in the fixture
    // Rabadon's amplifies the 18 ability power of the two adaptive shards: worth more with the page
    const rab = (b: typeof without) => b.items[0].effects.reduce((t, e) => t + e.gold, 0);
    expect(rab(withRunes)).toBeGreaterThan(rab(without));
    expect(withRunes.stats.abilityPower - without.stats.abilityPower).toBeGreaterThan(18);
    expect(withRunes.runePage).toEqual({ page: apPage, source: 'request', problems: [] });
  });
  it('every fixture rune model evaluates on every champion and preset without NaN or negative values', () => {
    for (const sc of data.scenarios) for (const k of data.kits) {
      const v = engine.valueBuild([], { scenario: sc, championId: k.id, runes: { primaryStyle: 8100, subStyle: 8000, perks: RUNE_MODELS_FIXTURE.map((m) => m.runeId).filter((id) => id > 6000), shards: [5005, 5008, 5001, 5011] } });
      for (const r of v.runes!) {
        expect(Number.isFinite(r.gold), `${k.id} ${sc.id} ${r.name}`).toBe(true);
        expect(r.gold, `${k.id} ${sc.id} ${r.name}`).toBeGreaterThanOrEqual(0);
        for (const l of r.lines) expect(Number.isFinite(l.gold) && l.gold >= 0, `${k.id} ${sc.id} ${r.name} ${l.label}`).toBe(true);
      }
    }
  });
  it('champion mode defaults to the champion\'s default page when the data has one, else no runes; "none" switches it off', () => {
    const withDefault = createEngine({ ...data, runePages: { Karthus: PAGE } });
    const b = withDefault.valueBuild([], { scenario: S, championId: 'Karthus' });
    expect(b.runePage?.source).toBe('default');
    expect(b.runes!.length).toBe(9);
    expect(withDefault.valueBuild([], { scenario: S, championId: 'Karthus', runes: 'none' }).runes).toBeUndefined();
    expect(engine.valueBuild([], { scenario: S, championId: 'Karthus' }).runes).toBeUndefined();     // no rune-pages data
    expect(withDefault.defaultRunePage!('Karthus')).toEqual(PAGE);
    expect(withDefault.defaultRunePage!('Zed')).toBeUndefined();
  });
  it('generic mode stays rune-less: the generic table is identical with and without rune data, whatever the request says', () => {
    const plain = createEngine({ ...data, runes: undefined, runeModels: undefined, runePages: undefined });
    const runed = createEngine({ ...data, runePages: Object.fromEntries(data.kits.map((k) => [k.id, PAGE])) });
    for (const sc of [S, findScenario(data.scenarios, 'late-squishy')]) {
      const a = plain.tableRows({ scenario: sc }), b = runed.tableRows({ scenario: sc, runes: PAGE });
      expect(b.map((r) => r.totals.totalGold)).toEqual(a.map((r) => r.totals.totalGold));
      expect(b.map((r) => r.totals.genericTotalGold)).toEqual(a.map((r) => r.totals.genericTotalGold));
    }
    expect(runed.valueBuild([item('Long Sword')], { scenario: S, runes: PAGE }).warnings.some((w) => /Runes are counted for a champion only/.test(w))).toBe(true);
  });
});

describe('damage calculator: rune procs and keystones in the combo (hand-computed on Testa)', async () => {
  const data = await fixtureData();
  const engine = createEngine(data) as DebugEngine;
  // Testa: 100 attack damage at every level, no abilities, no crit. Dummy: 100 armor → every physical hit × 0.5.
  const page = (keystone: number, primaryStyle = 8100, rows = [8126, 8140, 8135]): RunePage => ({ primaryStyle, subStyle: primaryStyle === 8000 ? 8100 : 8000,
    perks: [keystone, ...rows, ...(primaryStyle === 8000 ? [8126, 8140] : [9104, 8014])], shards: [5007, 5010, 5011] });
  const run = (keystone: number, primaryStyle: number, rows: number[], combo: string[], target: Partial<{ maxHealth: number; currentHealthPercent: number }> = {}, level = 1): DamageReport =>
    engine.damageCalc({ championId: 'Testa', level, runes: page(keystone, primaryStyle, rows), crit: 'none', combo,
      target: { maxHealth: target.maxHealth ?? 2000, currentHealthPercent: target.currentHealthPercent, armor: 100, magicResist: 100 } });
  const dmg = (r: DamageReport) => r.combo.steps.map((s) => Math.round(s.damage * 1e6) / 1e6);
  const DOM = [8126, 8140, 8135], PREC = [9104, 8014, 9101];

  it('Electrocute: 70 at level 1 (adaptive: physical for Testa) × 0.5 = 35, on the third separate hit; 160 at level 10', () => {
    const r = run(8112, 8100, DOM, ['A', 'A', 'A', 'A']);
    const proc = r.runeProcs.find((p) => p.runeId === 8112)!.lines[0];
    expect(proc.raw).toBeCloseTo(70, 9);
    expect(proc.afterMitigation).toBeCloseTo(35, 9);
    expect(proc.damageType).toBe('physical');
    expect(dmg(r)).toEqual([50, 50, 85, 50]);                      // once per combo (20 s cooldown)
    expect(r.combo.steps[2].what).toBe('Basic attack + Electrocute');
    expect(run(8112, 8100, DOM, ['A'], {}, 10).runeProcs[0].lines[0].raw).toBeCloseTo(160, 9);
    expect(r.itemProcs).toEqual([]);
  });
  it('Press the Attack: 40 × 0.5 = 20 on the third attack, then 8% more damage (the amplifier switches on after that hit)', () => {
    const r = run(8005, 8000, PREC, ['A', 'A', 'A', 'A', 'A']);
    expect(dmg(r)).toEqual([50, 50, 70, 54, 54]);
    // outside the combo the amplifier is applied at its modelled average (tunable: 50% of the fight → 4%)
    expect(r.autoAttack.afterMitigation).toBeCloseTo(52, 9);
    expect(r.warnings.some((w) => /Press the Attack: .* switches it on in full \(8%\) after the third basic attack/.test(w))).toBe(true);
  });
  it('First Strike: 7% more damage from the first hit on, that hit included', () => {
    expect(dmg(run(8369, 8300 as number, [8306, 8313, 8347], ['A', 'A']))).toEqual([53.5, 53.5]);
  });
  it('Dark Harvest: fires on the first hit that starts below 50% health: 30 × 0.5 = 15', () => {
    // 300 max health at 60% = 180: the first attack (50) brings it to 130 (43%), the second starts below 50%
    const r = run(8128, 8100, DOM, ['A', 'A', 'A'], { maxHealth: 300, currentHealthPercent: 60 });
    expect(dmg(r)).toEqual([50, 65, 50]);
    expect(r.runeProcs[0].lines[0].notes).toContain('only against a target below 50% health');
  });
  it('Cut Down: 8% more damage while the target is above 60% health', () => {
    // Precision primary with Cut Down in row 3: 200 health at 100% → 54 (above 60%), 146 (73%) → 54, 92 (46%) → 50
    const r = run(8005, 8000, [9104, 8017, 9101], ['A', 'A', 'A'], { maxHealth: 200 });
    // (with Press the Attack's proc on the third attack: 40 × 0.5 = 20, not amplified by Cut Down below 60%)
    expect(dmg(r)).toEqual([54, 54, 70]);
  });
  it('Conqueror: 2 stacks per hit, 1.8 adaptive force per stack at level 1 (× 0.6 = 1.08 AD); each hit sees the stacks before it', () => {
    const r = run(8010, 8000, PREC, ['A', 'A', 'A', 'A', 'A', 'A', 'A', 'A']);
    // (100 + 1.08 × min(12, 2k)) × 0.5 for the k-th attack (k from 0)
    expect(dmg(r).map((x) => Math.round(x * 1e4) / 1e4)).toEqual([50, 51.08, 52.16, 53.24, 54.32, 55.4, 56.48, 56.48]);
    expect(r.warnings.some((w) => /Conqueror: .* average stacks .* the combo stacks it hit by hit/.test(w))).toBe(true);
  });
});

describe.runIf(hasRealKits())('the real rune encodings (packages/models/src/runes)', async () => {
  const base = await appData('real');
  const models = await loadRuneModels();
  it('every rune model evaluates on every champion at two presets without NaN or negative values', () => {
    if (!models.length) return;
    const engine = createEngine({ ...base, runeModels: models });
    for (const sc of [findScenario(base.scenarios, 'early-bruiser'), findScenario(base.scenarios, 'late-squishy')]) for (const k of base.kits) {
      const v = engine.valueBuild([], { scenario: sc, championId: k.id, runes: { primaryStyle: 0, subStyle: 0, perks: models.map((m) => m.runeId), shards: [] } });
      for (const r of v.runes ?? []) for (const l of r.lines) expect(Number.isFinite(l.gold) && l.gold >= -1e-9, `${k.id} ${sc.id} ${r.name} ${l.label}`).toBe(true);
    }
  });
});

describe.runIf(hasRealKits() && fs.existsSync(path.join(REPO_ROOT, 'data/fixtures/riot/NA1_5625991781.match.json')))('match analysis: the real page and measured rune values', async () => {
  const base = await appData('real');
  // fixture rune data (end-of-game meanings for Electrocute, Cut Down, Grasp, Conqueror …) and the fixture encodings
  const engine = createEngine({ ...base, runes: RUNE_FIXTURE, runeModels: RUNE_MODELS_FIXTURE });
  const load = (id: string) => ({ match: JSON.parse(fs.readFileSync(path.join(REPO_ROOT, `data/fixtures/riot/${id}.match.json`), 'utf8')), timeline: JSON.parse(fs.readFileSync(path.join(REPO_ROOT, `data/fixtures/riot/${id}.timeline.json`), 'utf8')) });
  const g = load('NA1_5625991781');
  const analyse = (pid: number): MatchAnalysis => engine.analyzeMatch({ ...g, participantId: pid });

  it('Shen (1): the page is read, Grasp\'s measured damage (var1 795) and healing (var2 420) replace the estimate, the shares still sum exactly', () => {
    const a = analyse(1);
    expect(a.runePage!.perks).toEqual([8437, 8401, 8444, 8451, 8345, 8410]);
    const grasp = a.runes!.find((r) => r.runeId === 8437)!;
    expect(grasp.measured!.vars).toEqual([795, 420, 0]);
    expect(grasp.damage.physical + grasp.damage.magic + grasp.damage.true).toBeCloseTo(795, 6);
    expect(grasp.healing).toBeCloseTo(420, 6);
    expect(grasp.basis).toEqual({ damage: 'measured', healing: 'measured', shielding: 'estimate', mitigated: 'estimate' });
    expect(grasp.confidence).toBe('measured');                    // no model in the fixture: only its measured values
    expect(a.runes!.find((r) => r.runeId === 8401)!.basis.damage).toBe('measured');      // Shield Bash var1 1101
    for (const ty of TYPES) {
      const items = a.items.reduce((t, r) => t + r.damage[ty], 0), runes = a.runes!.reduce((t, r) => t + r.damage[ty], 0);
      expect(items + runes + a.baseAndKit.damage[ty]).toBeCloseTo(a.measured.damageToChampions[ty], 6);
      expect(a.baseAndKit.damage[ty]).toBeGreaterThanOrEqual(-1e-6);
      for (const m of a.perMinute) expect(m.itemDamage.reduce((t, x) => t + x.damage[ty], 0) + (m.runeDamage ?? []).reduce((t, x) => t + x.damage[ty], 0) + m.base[ty]).toBeCloseTo(m.measured.dealt[ty], 6);
    }
    const heal = a.reconciliation.find((l) => l.quantity === 'healing')!;
    expect(heal.runes).toBeGreaterThanOrEqual(420 - 1e-6);
    expect(heal.text).toMatch(/\+ runes [\d,]+ \+ map sources/);
  });
  it('Akali (3): Electrocute\'s measured damage (var1 2389) is credited; the shards\' stats come out of the base & kit residual', () => {
    const a = analyse(3);
    const el = a.runes!.find((r) => r.runeId === 8112)!;
    expect(el.measured!.vars[0]).toBe(2389);
    expect(el.damage.physical + el.damage.magic + el.damage.true).toBeCloseTo(2389, 6);
    expect(el.confidence).toBe('measured');
    // shards 5008 ×2 (adaptive force) are on the sheet now: the model's AP is closer to Riot's than without runes
    const plain = createEngine({ ...base, runes: undefined, runeModels: undefined, runePages: undefined }).analyzeMatch({ ...g, participantId: 3 });    // rune-less baseline
    const ap = (x: MatchAnalysis) => x.statCheck.find((s) => s.stat === 'abilityPower')!;
    expect(Math.abs(ap(a).meanDifference)).toBeLessThan(Math.abs(ap(plain).meanDifference));
    const shard = a.runes!.find((r) => r.runeId === 5008)!;
    expect(shard.basis.damage).toBe('estimate');
    expect(shard.damage.physical + shard.damage.magic + shard.damage.true).toBeGreaterThan(0);
  });
  it('Sylas (2): Conqueror\'s var1 is healing (159), measured; Jhin (4): Cut Down\'s var1 2790 is damage', () => {
    const s = analyse(2).runes!.find((r) => r.runeId === 8010)!;
    expect(s.healing).toBeCloseTo(159, 6);
    expect(s.basis.healing).toBe('measured');
    const j = analyse(4).runes!.find((r) => r.runeId === 8017)!;
    expect(j.damage.physical + j.damage.magic + j.damage.true).toBeCloseTo(2790, 6);
  });
});
