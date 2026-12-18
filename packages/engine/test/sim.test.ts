// Target dummy: the fight simulation (docs/SPEC-dps.md §1). Hand-computed cases on the round-number champion "Testa"
// (100 AD at every level, 1.0 attack speed, no abilities unless added) against a 100 armor / 100 magic resist dummy
// (every hit × 0.5), Jinx's autos from the calculator's own numbers, consistency with the combo, and the speed budget.

import { describe, expect, it } from 'vitest';
import { createEngine } from '../src/index.ts';
import type { AbilityKit, AppData, ChampionKit, FightSimRequest } from '../src/index.ts';
import { appData, engineFor, findScenario, hasRealKits, testKit } from './helpers.ts';

const DUMMY = { maxHealth: 1e6, armor: 100, magicResist: 100 };
const ability = (slot: AbilityKit['slot'], over: Partial<AbilityKit>): AbilityKit => ({ slot, name: `${slot}-test`, maxRank: 5, cooldown: [3], cost: [0], costType: 'none', isToggle: false, targeting: 'single',
  parts: [{ kind: 'damage', damageType: 'magic', base: [100], ratios: [] }], ...over });

async function engineWith(kits: ChampionKit[]) {
  const base = await appData('fixture');
  const data: AppData = { ...base, kits: [...base.kits, ...kits], runes: undefined, runeModels: undefined, runePages: undefined };
  return createEngine(data);
}
const sim = (engine: ReturnType<typeof createEngine>, over: Partial<FightSimRequest> & { championId: string }) =>
  engine.simulateFight({ level: 6, target: DUMMY, duration: 10, mode: 'auto', crit: 'none', stopAtKill: false, ...over } as FightSimRequest);
const casts = (r: { bySource: { source: string; casts?: number; hits?: number }[] }, s: string) => r.bySource.find((x) => x.source === s)?.casts ?? 0;

describe('the simulation on hand-made kits', async () => {
  const testa = testKit();
  const caster = testKit({ id: 'Caster', key: 9001, name: 'Caster' }, { Q: ability('Q', { cooldown: [3] }) });
  const toggler = testKit({ id: 'Toggler', key: 9002, name: 'Toggler' }, { W: ability('W', { isToggle: true, cooldown: [1], parts: [{ kind: 'damage', damageType: 'magic', base: [50], ratios: [], perSecond: true }] }) });
  const dotter = testKit({ id: 'Dotter', key: 9003, name: 'Dotter' }, { Q: ability('Q', { cooldown: [100], parts: [{ kind: 'damage', damageType: 'magic', base: [40], ratios: [], perSecond: true, duration: 4 }] }) });
  const charger = testKit({ id: 'Charger', key: 9004, name: 'Charger' }, { Q: ability('Q', { cooldown: [0.5], charges: { max: 2, recharge: [4] } }) });
  const manaUser = testKit({ id: 'Manaman', key: 9005, name: 'Manaman', usesMana: true, resource: 'Mana', base: { ...testa.base, mana: [300, 0], manaRegen: [0, 0] } }, { Q: ability('Q', { cooldown: [1], cost: [100], costType: 'mana' }) });
  const engine = await engineWith([testa, caster, toggler, dotter, charger, manaUser]);

  it('autos only: an attack every 1 ÷ attack speed from t = 0, each 100 × 0.5', () => {
    const r = sim(engine, { championId: 'Testa', mode: 'autos-only' });
    // attacks at 0, 1, …, 9 s: 10 attacks of 50
    expect(casts(r, 'A')).toBe(10);
    expect(r.totalDamage).toBeCloseTo(500, 9);
    expect(r.dps).toBeCloseTo(50, 9);
    expect(r.series[0]).toEqual({ t: 0, cumulative: 50, remainingHealth: 1e6 - 50 });
    expect(r.series.length).toBe(41);                                       // 0 to 10 s every 0.25 s
  });
  it('a caster with one ability on cooldown casts it floor(T ÷ cooldown) + 1 times', () => {
    // (a fight of exactly 3k seconds ends as the next cast would start: the formula holds for every other length)
    for (const T of [10, 7, 11, 2]) expect(casts(sim(engine, { championId: 'Caster', duration: T }), 'Q'), `T ${T}`).toBe(Math.floor(T / 3) + 1);
    const r = sim(engine, { championId: 'Caster' });
    expect(r.events.filter((e) => e.source === 'Q').map((e) => e.t)).toEqual([0, 3, 6, 9]);
    // each cast delays the next attack by its 0.25 s cast time
    expect(r.events.find((e) => e.source === 'A')!.t).toBeCloseTo(0.25, 9);
  });
  it('a toggle is on for the whole fight: 50 per second × 0.5 for 10 s = 250, ticking every 0.25 s', () => {
    const r = sim(engine, { championId: 'Toggler', mode: 'custom', priority: ['W'] });
    const w = r.bySource.find((x) => x.source === 'W')!;
    expect(w.damage).toBeCloseTo(250, 9);
    expect(w.hits).toBe(40);
  });
  it('damage over time ticks over its duration: 40 per second × 0.5 for 4 s = 80, from the cast on', () => {
    const r = sim(engine, { championId: 'Dotter', mode: 'custom', priority: ['Q'] });
    const q = r.events.filter((e) => e.source === 'Q');
    expect(q.reduce((t, e) => t + e.damage, 0)).toBeCloseTo(80, 9);
    expect(q[0].t).toBeCloseTo(0.25, 9);
    expect(q[q.length - 1].t).toBeCloseTo(4, 9);
  });
  it('charges: two at once, then one every 4 s of recharge - 4 casts in 10 s', () => {
    const r = sim(engine, { championId: 'Charger', mode: 'custom', priority: ['Q'] });
    expect(r.events.filter((e) => e.source === 'Q').map((e) => e.t)).toEqual([0, 0.5, 4, 8]);
  });
  it('time to kill: 4 attacks of 50 kill a 200-health dummy at 3 s, and the fight stops there', () => {
    const r = sim(engine, { championId: 'Testa', mode: 'autos-only', target: { maxHealth: 200, armor: 100, magicResist: 100 }, stopAtKill: true });
    expect(r.timeToKill).toBe(3);
    expect(r.duration).toBe(3);
    expect(r.events.length).toBe(4);
    expect(r.series[r.series.length - 1]).toMatchObject({ t: 3, remainingHealth: 0 });
  });
  it('resources: 300 mana and 100 per cast pay for 3 casts; without resources it is cast every second', () => {
    expect(casts(sim(engine, { championId: 'Manaman', mode: 'custom', priority: ['Q'] }), 'Q')).toBe(3);
    expect(casts(sim(engine, { championId: 'Manaman', mode: 'custom', priority: ['Q'], resources: false }), 'Q')).toBe(10);
    const log = sim(engine, { championId: 'Manaman', mode: 'custom', priority: ['Q'] }).resourceLog!;
    expect(log[0].mana).toBe(300);
    expect(Math.min(...log.map((x) => x.mana!))).toBeCloseTo(0, 9);
  });
});

describe.runIf(hasRealKits())('the simulation on the generated kits', async () => {
  const { data, engine } = await engineFor('real', undefined, { runes: 'none' });
  const item = (n: string) => data.items.find((i) => i.name === n)!.id;
  const mid = findScenario(data.scenarios, 'mid-bruiser');

  it('Jinx, autos only: attack speed × the expected crit attack after armor, from the calculator\'s own numbers', () => {
    const req = { championId: 'Jinx', level: 18, itemIds: [item('Infinity Edge'), item('Phantom Dancer'), item("Berserker's Greaves")], target: { maxHealth: 1e6, armor: 100, magicResist: 0 }, crit: 'expected' as const };
    const calc = engine.damageCalc(req);
    const r = engine.simulateFight({ ...req, duration: 10, mode: 'autos-only', stopAtKill: false });
    const as = calc.stats.attackSpeed, crit = calc.stats.critChancePercentEffective / 100, mult = calc.stats.critDamageMultiplier;
    // one attack: AD × (1 + crit chance × (crit damage − 1)) × the armor multiplier after penetration
    const perAttack = calc.stats.attackDamage * (1 + crit * (mult - 1)) * calc.mitigation.physical;
    expect(calc.autoAttack.afterMitigation).toBeCloseTo(perAttack, 6);
    const attacks = Math.ceil(10 * as - 1e-9);                         // at 0, 1 ÷ AS, 2 ÷ AS, … before 10 s
    expect(casts(r, 'A')).toBe(attacks);
    expect(r.totalDamage).toBeCloseTo(attacks * calc.autoAttack.total, 6);
    expect(r.dps).toBeCloseTo(attacks * calc.autoAttack.total / 10, 6);
  });
  it('a spellblade item procs on the first attack after each cast, at most once per its cooldown', () => {
    const r = engine.simulateFight({ championId: 'Garen', level: 11, itemIds: [item('Trinity Force')], target: { maxHealth: 1e6, armor: 0, magicResist: 0 }, duration: 10, mode: 'custom', priority: ['E', 'A'], stopAtKill: false });
    const tf = r.events.filter((e) => e.source === 'item' && e.sourceId === item('Trinity Force'));
    const eCasts = r.events.filter((e) => e.source === 'E').length;
    expect(tf.length).toBeGreaterThan(0);
    expect(tf.length).toBeLessThanOrEqual(eCasts);
    // each proc rides on an attack right after a cast
    for (const p of tf) expect(r.events.some((e) => e.source === 'A' && Math.abs(e.t - p.t) < 1e-9)).toBe(true);
  });
  it('consistency: the first events are the calculator\'s combo lines (same first step)', () => {
    const req = { championId: 'Darius', level: 11, itemIds: [item('Trinity Force')], target: { maxHealth: 5000, armor: 60, magicResist: 40 } };
    const combo = engine.damageCalc({ ...req, combo: ['Q', 'A'] });
    const r = engine.simulateFight({ ...req, duration: 3, mode: 'custom', priority: ['Q', 'A'], stopAtKill: false });
    const at0 = r.events.filter((e) => e.t === 0).reduce((t, e) => t + e.damage, 0);
    expect(at0).toBeCloseTo(combo.combo.steps[0].damage, 6);
    const att = r.events.filter((e) => e.t > 0 && e.t === r.events.find((x) => x.source === 'A')!.t).reduce((t, e) => t + e.damage, 0);
    expect(att).toBeCloseTo(combo.combo.steps[1].damage, 6);
    const autos = engine.simulateFight({ ...req, duration: 1, mode: 'autos-only', stopAtKill: false });
    expect(autos.events.filter((e) => e.t === 0).reduce((t, e) => t + e.damage, 0)).toBeCloseTo(engine.damageCalc({ ...req, combo: ['A'] }).combo.steps[0].damage, 6);
  });
  it('auto rotation explains itself; the shares sum to the total; the event log is capped', () => {
    const r = engine.simulateFight({ championId: 'Karthus', level: 16, target: { maxHealth: 1e6, armor: mid.target.armor, magicResist: mid.target.magicResist }, duration: 60, mode: 'auto', stopAtKill: false });
    expect(r.assumptions.some((a) => /^Auto rotation/.test(a))).toBe(true);
    expect(r.bySource.reduce((t, x) => t + x.share, 0)).toBeCloseTo(1, 9);
    expect(r.bySource.reduce((t, x) => t + x.damage, 0)).toBeCloseTo(r.totalDamage, 6);
    expect(r.byType.physical + r.byType.magic + r.byType.true).toBeCloseTo(r.totalDamage, 6);
    expect(r.events.length).toBeLessThanOrEqual(400);
  });
  it('is fast: a 10 s fight under 20 ms and a 30 s fight under 60 ms once warm', () => {
    const req = { championId: 'Jinx', level: 16, itemIds: [item('Infinity Edge'), item("Runaan's Hurricane"), item("Berserker's Greaves"), item('Trinity Force')], target: { maxHealth: 1e6, armor: 100, magicResist: 60 }, mode: 'auto' as const, stopAtKill: false };
    engine.simulateFight({ ...req, duration: 10 });
    const time = (duration: number) => { const t0 = performance.now(); for (let i = 0; i < 5; i++) engine.simulateFight({ ...req, duration }); return (performance.now() - t0) / 5; };
    expect(time(10)).toBeLessThan(20);
    expect(time(30)).toBeLessThan(60);
  });
});

// ---------------------------------------------------------------- interactive dummy (docs/SPEC-dummy-play.md §1)

describe('fight sessions on hand-made kits', async () => {
  const testa = testKit();
  const caster = testKit({ id: 'Caster', key: 9001, name: 'Caster' }, { Q: ability('Q', { cooldown: [3] }), W: ability('W', { cooldown: [5], parts: [] }) });
  const toggler = testKit({ id: 'Toggler', key: 9002, name: 'Toggler' }, { W: ability('W', { isToggle: true, cooldown: [1], parts: [{ kind: 'damage', damageType: 'magic', base: [50], ratios: [], perSecond: true }] }) });
  const dotter = testKit({ id: 'Dotter', key: 9003, name: 'Dotter' }, { Q: ability('Q', { cooldown: [100], parts: [{ kind: 'damage', damageType: 'magic', base: [40], ratios: [], perSecond: true, duration: 4 }] }) });
  const charger = testKit({ id: 'Charger', key: 9004, name: 'Charger' }, { Q: ability('Q', { cooldown: [0.5], charges: { max: 2, recharge: [4] } }) });
  const manaUser = testKit({ id: 'Manaman', key: 9005, name: 'Manaman', usesMana: true, resource: 'Mana', base: { ...testa.base, mana: [300, 0], manaRegen: [0, 0] } }, { Q: ability('Q', { cooldown: [1], cost: [100], costType: 'mana' }) });
  const engine = await engineWith([testa, caster, toggler, dotter, charger, manaUser]);
  const open = (championId: string, over: Record<string, unknown> = {}) => engine.createFightSession({ championId, level: 6, target: DUMMY, crit: 'none', ...over });

  it('an attack click faster than the attack interval is rejected with the time left', () => {
    const s = open('Testa');
    expect(s.act('A', 0)).toMatchObject({ accepted: true });
    expect(s.act('A', 0).events).toHaveLength(0);
    const early = s.act('A', 0.4);
    expect(early).toMatchObject({ accepted: false, reason: 'attack-not-ready' });
    expect(early.readyIn).toBeCloseTo(0.6, 9);
    expect(s.act('A', 1)).toMatchObject({ accepted: true });
    expect(s.state()).toMatchObject({ t: 1, totalDamage: 100, dps: 100 });   // 2 × 50 over the 1 s since the first hit
    expect(s.state().attack.interval).toBeCloseTo(1, 9);
  });
  it('Q on cooldown is rejected with the right readyIn; a cast blocks the attack for its cast time; not learned and no-damage', () => {
    const s = open('Caster');
    const q = s.act('Q', 0);
    expect(q.accepted).toBe(true);
    expect(q.events[0]).toMatchObject({ t: 0, source: 'Q', damage: 50 });
    expect(s.act('A', 0.1)).toMatchObject({ accepted: false, reason: 'attack-not-ready' });
    const again = s.act('Q', 1.2);
    expect(again).toMatchObject({ accepted: false, reason: 'cooldown' });
    expect(again.readyIn).toBeCloseTo(1.8, 9);
    expect(s.state().abilities.Q).toMatchObject({ learned: true, cooldown: 3, damaging: true });
    expect(s.state().abilities.Q.readyIn).toBeCloseTo(1.8, 9);
    expect(s.act('R', 1.5)).toMatchObject({ accepted: false, reason: 'not-learned' });
    expect(s.act('W', 1.5)).toMatchObject({ accepted: true, reason: 'no-damage', events: [] });
    expect(s.act('W', 2)).toMatchObject({ accepted: false, reason: 'cooldown' });
  });
  it('damage over time ticks on advance', () => {
    const s = open('Dotter');
    expect(s.act('Q', 0).events).toHaveLength(0);
    const ticks = s.advance(2);
    expect(ticks.map((e) => e.t)).toEqual([0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
    expect(ticks.reduce((t, e) => t + e.damage, 0)).toBeCloseTo(40, 9);    // 20 per second after magic resist
    expect(s.state().activeEffects.some((x) => /over time|Q-test/.test(x.label))).toBe(true);
    s.advance(10);
    expect(s.state().totalDamage).toBeCloseTo(80, 9);
  });
  it('a toggle switches on and off per press, ticking while on', () => {
    const s = open('Toggler');
    expect(s.act('W', 0)).toMatchObject({ accepted: true });
    expect(s.state().abilities.W.toggle).toEqual({ on: true });
    expect(s.advance(2)).toHaveLength(8);
    expect(s.act('W', 2)).toMatchObject({ accepted: true });
    expect(s.state().abilities.W.toggle).toEqual({ on: false });
    expect(s.advance(4)).toHaveLength(0);
    expect(s.state().totalDamage).toBeCloseTo(50 * 0.5 * 2, 9);
  });
  it('charges: two at once, the third waits for the recharge', () => {
    const s = open('Charger');
    expect(s.act('Q', 0).accepted).toBe(true);
    expect(s.act('Q', 0.5).accepted).toBe(true);
    const third = s.act('Q', 1);
    expect(third).toMatchObject({ accepted: false, reason: 'cooldown' });
    expect(third.readyIn).toBeCloseTo(3, 9);
    expect(s.state().abilities.Q.charges).toEqual({ current: 0, max: 2, nextIn: 3 });
    expect(s.act('Q', 4).accepted).toBe(true);
  });
  it('resource exhaustion: 300 mana pay for three casts', () => {
    const s = open('Manaman');
    for (const t of [0, 1, 2]) expect(s.act('Q', t).accepted).toBe(true);
    expect(s.act('Q', 3)).toMatchObject({ accepted: false, reason: 'resource' });
    expect(s.state().resource).toEqual({ kind: 'Mana', current: 0, max: 300 });
    expect(open('Manaman', { resources: false }).act('Q', 0).accepted).toBe(true);
  });
  it('death and reset: inputs after the kill return dead; reset restores everything', () => {
    const s = open('Testa', { target: { maxHealth: 100, armor: 100, magicResist: 100 } });
    s.act('A', 0); s.act('A', 1);
    expect(s.state()).toMatchObject({ dead: true, deathTime: 1, dummyHealth: 0 });
    expect(s.act('A', 3)).toMatchObject({ accepted: false, reason: 'dead' });
    s.reset();
    expect(s.state()).toMatchObject({ t: 0, dead: false, dummyHealth: 100, totalDamage: 0 });
    expect(s.act('A', 0).accepted).toBe(true);
  });
  it('is fast: 60 inputs per second, each act or advance well under 1 ms', () => {
    const s = open('Caster');
    const t0 = performance.now();
    let n = 0;
    for (let i = 0; i < 600; i++) { const t = i / 60; s.act(i % 7 === 0 ? 'Q' : 'A', t); s.advance(t + 1 / 120); n += 2; }
    expect((performance.now() - t0) / n).toBeLessThan(1);
  });
});

describe.runIf(hasRealKits())('fight sessions on the generated kits', async () => {
  const { data, engine } = await engineFor('real');
  const item = (n: string) => data.items.find((i) => i.name === n)!.id;
  it('equivalence: the inputs of a simulateFight custom run, played at the same times, give the same damage', () => {
    for (const [championId, items, priority] of [['Darius', ['Trinity Force', 'Sterak\'s Gage'], ['Q', 'W', 'E', 'R', 'A']], ['Karthus', ['Liandry\'s Torment'], ['Q', 'E', 'R', 'A']], ['Jinx', ['Infinity Edge', 'Kraken Slayer'], ['W', 'A']]] as const) {
      const req = { championId, level: 11, itemIds: items.map(item), target: { maxHealth: 1e6, armor: 80, magicResist: 60 } };
      const r = engine.simulateFight({ ...req, duration: 10, mode: 'custom', priority: [...priority], stopAtKill: false });
      const s = engine.createFightSession(req);
      // the rotation's inputs (attacks, casts, toggle switches) played at the same times
      expect(r.actions!.length).toBeGreaterThan(5);
      for (const x of r.actions!) expect(s.act(x.action, x.t).accepted, `${championId} ${x.action} at ${x.t}`).toBe(true);
      s.advance(10);
      expect(s.state().totalDamage, championId).toBeCloseTo(r.totalDamage, 6);
    }
  });
});

// ---------------------------------------------------------------- runes, items and actives in sessions (SPEC-dummy-runes-items-smite.md §1)

describe('sessions: rune states and procs (fixture runes on Testa)', async () => {
  const { RUNE_FIXTURE, RUNE_MODELS_FIXTURE } = await import('./fixtures/rune-models.fixture.ts');
  const base = await appData('fixture');
  const engine = createEngine({ ...base, kits: [...base.kits, testKit()], runes: RUNE_FIXTURE, runeModels: RUNE_MODELS_FIXTURE, runePages: undefined });
  const page = (keystone: number, primaryStyle: number) => ({ primaryStyle, subStyle: 8000, perks: [keystone], shards: [] });
  const open = (keystone: number, primaryStyle = 8100) => engine.createFightSession({ championId: 'Testa', level: 1, target: DUMMY, crit: 'none', runes: page(keystone, primaryStyle) });
  const rune = (s: ReturnType<typeof open>, id: number) => s.state().runes.find((r) => r.id === id)!;

  it('Electrocute: hit count 1, 2, then the pop on the third hit (its own event, procId rune:8112) and the cooldown - as in the combo', () => {
    const s = open(8112);
    const combo = engine.damageCalc({ championId: 'Testa', level: 1, target: DUMMY, crit: 'none', runes: page(8112, 8100), combo: ['A', 'A', 'A'] }).combo.steps.map((x) => x.damage);
    expect(rune(s, 8112)).toMatchObject({ keystone: true, state: 'idle', stacks: { current: 0, max: 3 } });
    const a1 = s.act('A', 0);
    expect(rune(s, 8112)).toMatchObject({ state: 'charging', stacks: { current: 1, max: 3 } });
    s.act('A', 1);
    expect(rune(s, 8112).stacks).toEqual({ current: 2, max: 3 });
    const a3 = s.act('A', 2);
    const pop = a3.events.find((e) => e.procId === 'rune:8112')!;
    expect(pop).toMatchObject({ kind: 'proc', source: 'rune', sourceId: 8112, damage: 35 });
    expect(a3.events.find((e) => e.source === 'A')).toMatchObject({ kind: 'hit', damage: 50 });
    expect([a1.events, a3.events].map((ev) => ev.reduce((t, e) => t + e.damage, 0))).toEqual([combo[0], combo[2]]);
    expect(rune(s, 8112)).toMatchObject({ state: 'cooldown', cooldown: { total: 20, remaining: 20 } });
    s.reset();
    expect(rune(s, 8112)).toMatchObject({ state: 'idle', stacks: { current: 0, max: 3 } });
  });
  it('Conqueror stacks 2 per hit up to 12; Press the Attack counts to 3, then its exposure is active', () => {
    const s = open(8010, 8000);
    const seen: number[] = [];
    for (let i = 0; i < 8; i++) { s.act('A', i); seen.push(rune(s, 8010).stacks!.current); }
    // the stacks after each attack are those the next attack is read at (the combo reads 2k before the k-th attack)
    expect(seen).toEqual([2, 4, 6, 8, 10, 12, 12, 12]);
    expect(rune(s, 8010).state).toBe('active');
    const p = open(8005, 8000);
    p.act('A', 0); p.act('A', 1);
    expect(rune(p, 8005).stacks).toEqual({ current: 2, max: 3 });
    const third = p.act('A', 2);
    expect(third.events.some((e) => e.procId === 'rune:8005')).toBe(true);
    // the exposure is on (state 'active' wins over the proc's cooldown, which is still reported)
    expect(rune(p, 8005)).toMatchObject({ state: 'active', cooldown: { total: 6, remaining: 6 } });
    p.advance(9);                                                         // the 6 s cooldown from 2 s is over at 8 s
    expect(rune(p, 8005).state).toBe('active');                          // the exposure stays on (no duration in the fixture)
    expect(rune(p, 8005).cooldown).toBeUndefined();
  });
});

describe.runIf(hasRealKits())('sessions: items - separate proc events, actives, passive states', async () => {
  const { data, engine } = await engineFor('real', undefined, { runes: 'none' });
  const item = (n: string) => data.items.find((i) => i.name === n)!.id;
  const target = { maxHealth: 3000, armor: 80, magicResist: 60 };
  it('Lich Bane: the attack after a cast carries its spellblade as its own event; the sum equals the merged combo step', () => {
    const req = { championId: 'Ahri', level: 11, itemIds: [item('Lich Bane')], target };
    const s = engine.createFightSession(req);
    const q = s.act('Q', 0);
    expect(s.state().items[0]).toMatchObject({ slot: 1, id: item('Lich Bane'), passive: { state: 'ready' } });
    const a = s.act('A', 0.25);
    const sb = a.events.find((e) => e.procId === `item:${item('Lich Bane')}:spellblade`)!;
    expect(sb).toMatchObject({ kind: 'proc', source: 'item', sourceId: item('Lich Bane'), damageType: 'magic' });
    const atk = a.events.find((e) => e.source === 'A' && e.what === 'Basic attack')!;
    const calc = engine.damageCalc({ ...req, combo: ['Q', 'A'] });
    expect(atk.damage).toBeCloseTo(calc.autoAttack.afterMitigation, 6);
    expect(sb.damage).toBeCloseTo(calc.itemProcs[0].lines[0].afterMitigation, 6);
    expect(q.events.reduce((t, e) => t + e.damage, 0)).toBeCloseTo(calc.combo.steps[0].damage, 6);
    expect(a.events.reduce((t, e) => t + e.damage, 0)).toBeCloseTo(calc.combo.steps[1].damage, 6);
    expect(s.state().items[0].passive).toMatchObject({ state: 'cooldown', cooldown: { total: 1.5 } });
    // within the 1.5 s cooldown a second cast + attack does not proc
    s.act('W', 0.6);
    expect(s.act('A', 1.6).events.some((e) => e.procId?.startsWith(`item:${item('Lich Bane')}`))).toBe(false);
    expect(s.state().bySource.some((b) => b.source === `item:${item('Lich Bane')}` && b.damage > 0)).toBe(true);
  });
  it('Blade of the Ruined King: an on-hit event per attack, read at the dummy\'s current health (it shrinks as the dummy falls)', () => {
    const s = engine.createFightSession({ championId: 'Jinx', level: 11, itemIds: [item('Blade of The Ruined King')], target });
    const p1 = s.act('A', 0).events.find((e) => e.procId === `item:${item('Blade of The Ruined King')}:on-hit`)!;
    const p2 = s.act('A', 2).events.find((e) => e.procId === `item:${item('Blade of The Ruined King')}:on-hit`)!;
    expect(p1).toMatchObject({ kind: 'proc', source: 'item' });
    expect(p2.damage).toBeLessThan(p1.damage);
    const calc = engine.damageCalc({ championId: 'Jinx', level: 11, itemIds: [item('Blade of The Ruined King')], target, combo: ['A', 'A'] });
    expect(p1.damage).toBeCloseTo(calc.autoAttack.onHit.find((l) => /Ruined King/.test(l.label) || l.label === calc.itemProcs[0].lines[0].label)!.afterMitigation, 6);
  });
  it('Kraken Slayer: every third attack, with the count on the item', () => {
    const s = engine.createFightSession({ championId: 'Jinx', level: 11, itemIds: [item('Kraken Slayer')], target });
    const procs: boolean[] = [];
    for (let i = 0; i < 6; i++) procs.push(s.act('A', i * 2).events.some((e) => e.procId === `item:${item('Kraken Slayer')}:proc`));
    expect(procs).toEqual([false, false, true, false, false, true]);
    expect(s.state().items[0].passive).toMatchObject({ stacks: { current: 0, max: 3 } });
  });
  it('item actives: Rocketbelt deals its active damage (kind active) and goes on cooldown; Zhonya\'s is no-damage; a slot without an active is not-learned', () => {
    const s = engine.createFightSession({ championId: 'Ahri', level: 11, itemIds: [item("Zhonya's Hourglass"), item('Hextech Rocketbelt'), item('Lich Bane')], target });
    const st = s.state().items;
    expect(st.map((x) => x.active?.damaging)).toEqual([false, true, undefined]);
    const rb = s.act('I2', 0);
    expect(rb.accepted).toBe(true);
    const ev = rb.events.find((e) => e.procId === `item:${item('Hextech Rocketbelt')}:missiles`)!;
    expect(ev).toMatchObject({ kind: 'active', source: 'item' });
    const calcLine = engine.damageCalc({ championId: 'Ahri', level: 11, itemIds: [item("Zhonya's Hourglass"), item('Hextech Rocketbelt'), item('Lich Bane')], target }).itemProcs.find((p) => p.itemId === item('Hextech Rocketbelt'))!.lines[0];
    expect(ev.damage).toBeCloseTo(calcLine.afterMitigation, 6);
    const again = s.act('I2', 1);
    expect(again).toMatchObject({ accepted: false, reason: 'cooldown' });
    expect(again.readyIn).toBeCloseTo(st[1].active!.cooldown - 1, 6);
    expect(s.act('I1', 1)).toMatchObject({ accepted: true, reason: 'no-damage', events: [] });
    expect(s.state().items[0].active!.readyIn).toBeCloseTo(st[0].active!.cooldown, 6);
    expect(s.act('I3', 1)).toMatchObject({ accepted: false, reason: 'not-learned' });
    expect(s.act('I6', 1)).toMatchObject({ accepted: false, reason: 'not-learned' });
    // the attack timer is untouched by an active
    expect(s.act('A', 1).accepted).toBe(true);
    s.reset();
    expect(s.state().items.map((x) => x.active?.readyIn ?? 0)).toEqual([0, 0, 0]);
    // simulateFight does not use actives
    const r = engine.simulateFight({ championId: 'Ahri', level: 11, itemIds: [item('Hextech Rocketbelt')], target, duration: 10, mode: 'auto', stopAtKill: false });
    expect(r.events.some((e) => e.kind === 'active')).toBe(false);
  });
  it('every proc in simulateFight is its own event: the attack events carry only the attack', () => {
    const r = engine.simulateFight({ championId: 'Jinx', level: 11, itemIds: [item('Kraken Slayer'), item('Blade of The Ruined King')], target: { maxHealth: 1e6, armor: 80, magicResist: 60 }, duration: 10, mode: 'autos-only', stopAtKill: false });
    const calc = engine.damageCalc({ championId: 'Jinx', level: 11, itemIds: [item('Kraken Slayer'), item('Blade of The Ruined King')], target: { maxHealth: 1e6, armor: 80, magicResist: 60 } });
    for (const e of r.events.filter((x) => x.source === 'A' && x.what === 'Basic attack')) expect(e.damage).toBeCloseTo(calc.autoAttack.afterMitigation, 6);
    expect(r.events.filter((x) => x.kind === 'proc').every((x) => !!x.procId)).toBe(true);
    expect(r.bySource.filter((b) => b.source.startsWith('item:')).length).toBe(2);
  });
});
