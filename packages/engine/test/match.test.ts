// Match analysis (docs/SPEC-match.md §2) on the Riot fixtures. The fixtures are real players' games: they are read here
// by path from data/fixtures/riot and never copied anywhere else.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { effectiveResistance, replayInventory } from '../src/index.ts';
import type { MatchAnalysis, RiotMatch, RiotTimeline } from '../src/index.ts';
import { REPO_ROOT, engineFor, hasRealKits } from './helpers.ts';

const FIXTURES = path.join(REPO_ROOT, 'data/fixtures/riot');
const GAMES = ['NA1_5625991781', 'NA1_5620153301', 'NA1_5327776887'];
const load = (id: string) => ({
  match: JSON.parse(fs.readFileSync(path.join(FIXTURES, `${id}.match.json`), 'utf8')) as RiotMatch,
  timeline: JSON.parse(fs.readFileSync(path.join(FIXTURES, `${id}.timeline.json`), 'utf8')) as RiotTimeline,
});
const haveFixtures = GAMES.every((g) => fs.existsSync(path.join(FIXTURES, `${g}.match.json`)));
const TYPES = ['physical', 'magic', 'true'] as const;

describe('replayInventory (no data needed)', () => {
  const ev = (type: string, t: number, extra: Record<string, number>) => ({ type, timestamp: t, participantId: 1, ...extra });
  it('purchases, combines, sells, undos and transforms', () => {
    const events = [
      ev('ITEM_PURCHASED', 1000, { itemId: 1001 }),                    // Boots
      ev('ITEM_PURCHASED', 2000, { itemId: 1052 }),                    // a component
      ev('ITEM_DESTROYED', 3000, { itemId: 1001 }), ev('ITEM_PURCHASED', 3000, { itemId: 3020 }),   // combine
      ev('ITEM_UNDO', 3500, { beforeId: 3020, afterId: 0 }),           // undo: the boots come back, 3020 never owned
      ev('ITEM_SOLD', 4000, { itemId: 1052 }), ev('ITEM_UNDO', 4200, { beforeId: 0, afterId: 1052 }),   // sell undone
      ev('ITEM_PURCHASED', 5000, { itemId: 2420 }),
      ev('ITEM_DESTROYED', 6000, { itemId: 2420 }),                    // stasis used: transforms into 2421
      ev('ITEM_DESTROYED', 7000, { itemId: 9999 }),                    // not owned: ignored
    ];
    const { instances, ignored } = replayInventory(events, 1, 10000, (id) => (id === 2420 ? [2421] : []));
    const span = (id: number) => instances.filter((i) => i.itemId === id).map((i) => [i.from, i.to]);
    expect(span(1001)).toEqual([[1000, 10000]]);
    expect(span(3020)).toEqual([]);
    expect(span(1052)).toEqual([[2000, 10000]]);
    expect(span(2420)).toEqual([[5000, 6000]]);
    expect(span(2421)).toEqual([[6000, 10000]]);
    expect(ignored).toBe(1);
  });
});

describe.runIf(hasRealKits() && haveFixtures)('analyzeMatch on the Riot fixtures', async () => {
  const { engine, data } = await engineFor('real');
  const analyses = new Map<string, MatchAnalysis>();
  const analyse = (id: string, pid: number) => {
    const key = `${id}#${pid}`;
    let a = analyses.get(key);
    if (!a) { a = engine.analyzeMatch({ ...load(id), participantId: pid }); analyses.set(key, a); }
    return a;
  };

  it('the shares sum to Riot\'s measured totals exactly: every game, every player, every damage type and every minute', () => {
    for (const id of GAMES) for (let pid = 1; pid <= 10; pid++) {
      const a = analyse(id, pid);
      for (const ty of TYPES) {
        // items + runes (the player's page, runes.json / rune models when present) + base & kit = measured
        const items = a.items.reduce((t, r) => t + r.damage[ty], 0) + (a.runes ?? []).reduce((t, r) => t + r.damage[ty], 0);
        expect(items + a.baseAndKit.damage[ty], `${id} #${pid} ${ty}`).toBeCloseTo(a.measured.damageToChampions[ty], 6);
        for (const m of a.perMinute) expect(m.itemDamage.reduce((t, x) => t + x.damage[ty], 0) + (m.runeDamage ?? []).reduce((t, x) => t + x.damage[ty], 0) + m.base[ty]).toBeCloseTo(m.measured.dealt[ty], 6);
        expect(a.baseAndKit.damage[ty], `${id} #${pid} ${ty}: base & kit never negative`).toBeGreaterThanOrEqual(-1e-6);
      }
      const line = a.reconciliation.find((l) => l.quantity === 'damage to champions')!;
      expect(line.items + (line.runes ?? 0) + line.baseAndKit).toBeCloseTo(line.measured, 6);
      // the timeline's last frame is the match total (Riot), so no rescaling was needed
      expect(a.warnings.some((w) => /rescaled to the match total/.test(w)), `${id} #${pid}`).toBe(false);
    }
  });
  it('nothing is attributed to an item outside the time it was owned', () => {
    for (const id of GAMES) for (let pid = 1; pid <= 10; pid++) {
      const a = analyse(id, pid);
      for (const m of a.perMinute) for (const x of m.itemDamage) {
        if (x.damage.physical + x.damage.magic + x.damage.true <= 0) continue;
        const row = a.items.find((r) => r.itemId === x.itemId)!;
        expect(row.owned.some((s) => s.from < m.to && s.to > m.from), `${id} #${pid} item ${x.itemId} minute ${m.minute}`).toBe(true);
      }
    }
  });
  it('ownership intervals follow the purchase events: combines end the components, undos erase, transforms continue', () => {
    const a = analyse('NA1_5625991781', 3);                            // Akali
    const row = (name: string) => a.items.find((r) => r.name === name)!;
    // Hextech Alternator bought at 5:34, consumed by Hextech Gunblade at 10:50.857
    expect(row('Hextech Alternator').owned[0]).toEqual({ from: 334453, to: 650857 });
    expect(row('Hextech Gunblade').owned[0].from).toBe(650857);
    // Sorcerer's Shoes bought at 5:31.814 and undone 2 s later: not owned then; the Boots it consumed came back
    expect(row("Sorcerer's Shoes").owned[0].from).toBe(764897);
    expect(row('Boots').owned).toEqual([{ from: 208519, to: 764897 }]);
    // Seeker's Armguard → Shattered Armguard (stasis used, no event for the new item) → consumed by Zhonya's
    expect(row("Seeker's Armguard").owned).toEqual([{ from: 1065174, to: 1100704 }]);
    expect(row('Shattered Armguard').owned).toEqual([{ from: 1100704, to: 1183123 }]);
    expect(row("Zhonya's Hourglass").owned[0].from).toBe(1183123);
    // every purchase of an item in the table that was not undone opens a span at that time
    const tl = load('NA1_5625991781').timeline;
    const undone = new Set<number>();
    const evs = tl.info.frames.flatMap((f) => f.events).filter((e) => e.participantId === 3);
    for (const e of evs) if (e.type === 'ITEM_UNDO' && e.beforeId && !e.afterId) { const p = [...evs].reverse().find((x) => x.type === 'ITEM_PURCHASED' && x.itemId === e.beforeId && x.timestamp <= e.timestamp); if (p) undone.add(p.timestamp); }
    for (const e of evs) if (e.type === 'ITEM_PURCHASED' && !undone.has(e.timestamp)) {
      const r = a.items.find((x) => x.itemId === e.itemId);
      if (r) expect(r.owned.some((s) => s.from === e.timestamp), `${r.name} at ${e.timestamp}`).toBe(true);
    }
    // the support quest: granted at the start, then World Atlas → Runic Compass → Bounty of Worlds → Dream Maker (Soraka)
    const s = analyse('NA1_5620153301', 5);
    const chain = ['World Atlas', 'Runic Compass', 'Bounty of Worlds', 'Dream Maker'].map((nm) => s.items.find((r) => r.name === nm)!.owned[0]);
    expect(chain[0].from).toBe(0);
    for (let i = 1; i < chain.length; i++) expect(chain[i].from).toBe(chain[i - 1].to);
    expect(s.inventoryCheck).toEqual({ missingFromReplay: [], extraInReplay: [] });
  });
  it('the replay is checked against the end-of-game items', () => {
    const akali = analyse('NA1_5625991781', 3);
    expect(akali.inventoryCheck).toEqual({ missingFromReplay: [], extraInReplay: [] });
    expect(akali.warnings.some((w) => /Sorcerer's Shoes was upgraded to Spellslinger's Shoes/.test(w))).toBe(true);
    const lucian = analyse('NA1_5620153301', 9);
    expect(lucian.inventoryCheck.extraInReplay).toContain(3047);      // bought, never sold, missing at the end
    expect(lucian.warnings.some((w) => /differs from the end-of-game items/.test(w))).toBe(true);
  });
  it('mitigation and healing are never negative; the model is scaled down where it exceeds Riot\'s totals', () => {
    for (const id of GAMES) for (let pid = 1; pid <= 10; pid++) {
      const a = analyse(id, pid);
      for (const r of a.items) {
        for (const v of [r.mitigated.armor, r.mitigated.mr, r.mitigated.other, r.healing, r.shielding, r.damage.physical, r.damage.magic, r.damage.true]) expect(v).toBeGreaterThanOrEqual(0);
      }
      for (const v of [a.baseAndKit.mitigated.armor, a.baseAndKit.mitigated.mr, a.baseAndKit.healing, a.baseAndKit.shielding]) expect(v).toBeGreaterThanOrEqual(-1e-9);
      const items = a.items.reduce((t, r) => t + r.healing, 0);
      expect(items).toBeLessThanOrEqual(a.measured.totalHeal - a.measured.healFromMapSources + 1e-6);
      expect(a.items.reduce((t, r) => t + r.shielding, 0)).toBeLessThanOrEqual(a.measured.shieldsOnTeammates + 1e-6);
    }
    const akali = analyse('NA1_5625991781', 3);
    expect(akali.warnings.some((w) => /modelled healing .* scaled down/.test(w))).toBe(true);
  });
  it('hand check: one minute of armor mitigation from the raw frames (Akali, fixture 1)', () => {
    const a = analyse('NA1_5625991781', 3);
    const { timeline, match } = load('NA1_5625991781');
    const enemies = match.info.participants.filter((p) => p.teamId !== 100).map((p) => String(p.participantId));
    // a late minute in which nothing changes (same level and items at both ends)
    const m = a.perMinute.find((x, i) => i > 25 && a.perMinute[i - 1].level === x.level && JSON.stringify(a.perMinute[i - 1].items) === JSON.stringify(x.items) && x.measured.taken.physical > 0)!;
    const f0 = timeline.info.frames[m.minute - 1], f1 = timeline.info.frames[m.minute];
    const taken = (f1.participantFrames['3'].damageStats!.physicalDamageTaken ?? 0) - (f0.participantFrames['3'].damageStats!.physicalDamageTaken ?? 0);
    const avg = (f: typeof f0, k: 'armorPen' | 'armorPenPercent') => enemies.reduce((t, e) => t + (f.participantFrames[e].championStats![k] ?? 0), 0) / enemies.length;
    const pen = (avg(f0, 'armorPenPercent') + avg(f1, 'armorPenPercent')) / 2, leth = (avg(f0, 'armorPen') + avg(f1, 'armorPen')) / 2;
    const armor = f1.participantFrames['3'].championStats!.armor!;
    const expected = taken * Math.max(0, effectiveResistance(armor, 0, 0, pen, leth)) / 100;
    const got = m.baseMitigated.armor + m.itemMitigated.reduce((t, x) => t + x.mitigated.armor, 0);
    expect(m.measured.taken.physical).toBe(taken);
    expect(got).toBeCloseTo(expected, 6);
    // and the items' part is their share of the armor: Zhonya's Hourglass's 50 of the player's total
    const zh = m.itemMitigated.find((x) => x.itemId === 3157)!;
    expect(zh.mitigated.armor).toBeCloseTo(expected * (data.items.find((i) => i.id === 3157)!.stats.armor ?? 0) / armor, 6);
  });
  it('hand check: measured item actives come from the kill breakdowns (Akali\'s Hextech Rocketbelt)', () => {
    const a = analyse('NA1_5625991781', 3);
    const { timeline } = load('NA1_5625991781');
    let magic = 0, entries = 0;
    for (const f of timeline.info.frames) for (const e of f.events) if (e.type === 'CHAMPION_KILL') for (const x of e.victimDamageReceived ?? []) if (x.participantId === 3 && x.spellName === '3152active') { magic += x.magicDamage ?? 0; entries++; }
    const rb = a.items.find((r) => r.itemId === 3152)!;
    expect(rb.measuredActiveDamage).toEqual({ physical: 0, magic, true: 0, entries });
    expect(entries).toBeGreaterThan(0);
    expect(a.measured.itemActiveDamage.magic).toBe(magic);
  });
  it('hand check: Darius (fixture 2) and Camille (fixture 3) - measured totals and reconciliation text', () => {
    const d = analyse('NA1_5620153301', 1);
    expect(d.measured.damageToChampions).toEqual({ physical: 14683, magic: 92, true: 4517, total: 19293 });
    expect(d.reconciliation.find((l) => l.quantity === 'physical damage to champions')!.text).toMatch(/^measured physical damage 14,683 = items [\d,]+ (\+ runes [\d,]+ )?\+ base & kit [\d,]+$/);
    // Death's Dance's damage reduction and Plated Steelcaps' attack reduction appear as "other" mitigation
    expect(d.items.find((r) => r.name === "Death's Dance")!.mitigated.other).toBeGreaterThan(0);
    expect(d.items.find((r) => r.name === 'Plated Steelcaps')!.mitigated.other).toBeGreaterThan(0);
    const c = analyse('NA1_5327776887', 1);
    expect(c.gamePatch).toBe('15.14');
    expect(c.measured.damageToChampions.total).toBe(9177);
    expect(c.inventoryCheck.missingFromReplay).toContain(2422);       // free boots from a rune: no purchase event, not in the 16.23 data
  });
  it('patch mismatch: warned, items missing from the current data are not modelled, changed items can be marked', () => {
    const jhin = analyse('NA1_5625991781', 4);
    expect(jhin.patchMismatch).toBe(true);
    expect(jhin.gamePatch).toBe('16.16');
    expect(jhin.dataPatch).toBe(data.patch);
    expect(jhin.warnings.some((w) => /played on patch 16\.16; items are valued with the site's 16\.23/.test(w))).toBe(true);
    const unknown = jhin.items.find((r) => r.itemId === 3097)!;
    expect(unknown.confidence).toBe('not-modelled');
    expect(unknown.damage).toEqual({ physical: 0, magic: 0, true: 0 });
    expect(jhin.warnings.some((w) => /Not modelled for this patch .*3097/.test(w))).toBe(true);
    // with the match patch's item list, an item whose text changed is marked
    const ie = data.items.find((i) => i.id === 3031)!;
    const marked = engine.analyzeMatch({ ...load('NA1_5625991781'), participantId: 4 }, { patchItems: [{ id: 3031, textHash: 'something-else' }, { id: 3036, textHash: data.items.find((i) => i.id === 3036)!.textHash }] });
    expect(marked.items.find((r) => r.itemId === ie.id)!.confidence).toBe('not-modelled');
    expect(marked.items.find((r) => r.itemId === ie.id)!.notModelled).toMatch(/text changed/);
    expect(marked.items.find((r) => r.itemId === 3036)!.confidence).toBe('estimate');
    // the same game labelled with the site's patch: no mismatch
    const g = load('NA1_5625991781');
    const same = engine.analyzeMatch({ match: { ...g.match, info: { ...g.match.info, gameVersion: `${data.patch}.1` } }, timeline: g.timeline, participantId: 4 });
    expect(same.patchMismatch).toBe(false);
    expect(same.warnings.some((w) => /played on patch/.test(w))).toBe(false);
  });
  it('the actual stats are a cross-check of the engine\'s sheet', () => {
    const a = analyse('NA1_5625991781', 3);
    const ad = a.statCheck.find((s) => s.stat === 'attackDamage')!;
    expect(Math.abs(ad.meanDifference)).toBeLessThan(15);              // base AD by level is the same model
    const as = a.statCheck.find((s) => s.stat === 'bonusAttackSpeed')!;
    expect(Math.abs(as.meanDifference)).toBeLessThan(5);               // Riot's attackSpeed = 100 + bonus %
    expect(a.warnings.some((w) => /ability haste as 0/.test(w))).toBe(true);
    for (const m of a.perMinute) { expect(m.actual.attackDamage).toBeGreaterThan(0); expect(m.model.attackDamage).toBeGreaterThan(0); }
  });
  it('is fast enough: under 200 ms per analysis once the engine is warm', () => {
    analyse('NA1_5625991781', 7);
    for (const [id, pid] of [['NA1_5625991781', 2], ['NA1_5620153301', 7], ['NA1_5327776887', 5]] as const) {
      const g = load(id);
      const t0 = performance.now();
      engine.analyzeMatch({ ...g, participantId: pid });
      expect(performance.now() - t0, `${id} #${pid}`).toBeLessThan(200);
    }
  });
  it('rejects a participant that is not in the match', () => {
    expect(() => engine.analyzeMatch({ ...load('NA1_5327776887'), participantId: 11 })).toThrow(/No participant 11/);
  });
});
