// Rune round 2 (docs/rune-backlog.md, "Orchestrator decisions"): the additive schema - per-level Nums, stage-dependent
// tunable defaults, holder-health conditions and ratio, the triggers firstAttacksAfterCooldown / atFullStacks, the
// afterHits charge-up, per-source ramp rates, damageAmp.duration and onImmobilize in the combo, requires flags - and
// the fit references with rune pages (decision 1). Hand-computed on the round-number champion "Testa" (100 AD at every
// level, 1.0 attack speed, 1000 health, no abilities unless added) against a 100-armor dummy (every physical hit × 0.5).

import { describe, expect, it } from 'vitest';
import { createEngine, evaluateEffect, resolveAmount, resolveNum, rampShare, derive } from '../src/index.ts';
import type { AbilityKit, AppData, EngineDebug, ChampionKit, DamageReport, Effect, RuneModel, RunePage, Scenario } from '../src/index.ts';
import { TEST_SCENARIO as T, appData, findScenario, hasRealKits, testKit, testPoint } from './helpers.ts';
import { RUNE_FIXTURE } from './fixtures/rune-models.fixture.ts';

const head = (runeId: number, name: string) => ({ runeId, name, reviewedPatch: '16.23.1', textHash: 'test' });
const PAGE = (...perks: number[]): RunePage => ({ primaryStyle: 8100, subStyle: 8000, perks, shards: [] });
const stun: AbilityKit = { slot: 'Q', name: 'Bash', maxRank: 5, cooldown: [8], cost: [0], costType: 'none', isToggle: false, targeting: 'single',
  parts: [{ kind: 'damage', damageType: 'physical', base: [100], ratios: [] }], cc: ['stun'] };

async function engineWith(models: RuneModel[], kits: ChampionKit[] = [testKit()]) {
  const base = await appData('fixture');
  const data: AppData = { ...base, kits: [...base.kits, ...kits], runes: RUNE_FIXTURE, runeModels: models, runePages: undefined };
  return createEngine(data);
}
const combo = (r: DamageReport) => r.combo.steps.map((s) => Math.round(s.damage * 1e6) / 1e6);

describe('per-level Nums and stage-dependent tunable defaults', () => {
  const kit = testKit();
  it('an array of 18 values is read at the holder\'s level wherever a Num is (cooldowns, caps, uptimes, scales)', () => {
    const curve = Array.from({ length: 18 }, (_, i) => 10 * (i + 1));
    expect(resolveNum(curve, 0, kit, undefined, undefined, { ...T, level: 6 })).toBe(60);
    expect(resolveNum(curve, 0, kit, undefined, undefined, { ...T, level: 18 })).toBe(180);
    // Amount.cap as a level curve: 100 capped at 60 at level 6
    expect(resolveAmount({ base: 100, cap: curve }, kit, derive(kit, 6, {}) as never, { ...T, level: 6 }, undefined, undefined).value).toBe(60);
    // a trigger cooldown as a level curve: periodic with 90 s at level 6 vs 10 s at level 1 → fewer procs at level 6
    const cds = Array.from({ length: 18 }, (_, i) => (i === 5 ? 90 : 10));
    const ef: Effect = { id: 'p', label: 'p', grade: 'B', type: 'damage', damageType: 'true', amount: { base: 100 }, trigger: { kind: 'periodic', cooldown: cds } };
    const n = (level: number) => Number(evaluateEffect(ef, testPoint(kit, {}, { ...T, level })).steps.find((s) => s.label === 'Triggers')!.value);
    expect(n(6)).toBeLessThan(n(1));
  });
  it('byStage gives the default by game stage; `default` stays the plain number; a user value always wins', () => {
    const tunables = { souls: { label: 'souls', default: 8, min: 0, max: 40, step: 1, byStage: { early: 2, mid: 8, late: 18, full: 25 } } };
    const at = (S: Scenario, given?: number) => resolveNum({ $t: 'souls' }, 0, kit, tunables, given === undefined ? undefined : { souls: given }, S);
    expect(at({ ...T, id: 'early-bruiser' })).toBe(2);
    expect(at({ ...T, id: 'late-tank' })).toBe(18);
    expect(at({ ...T, id: 'test', stage: 'full' })).toBe(25);
    expect(at({ ...T, id: 'test' })).toBe(8);                 // stage unknown: `default`
    expect(at({ ...T, id: 'late-tank' }, 5)).toBe(5);
  });
});

describe('holder health: the missing-health ratio and the health-window conditions', () => {
  const kit = testKit();
  it('fight model: health spread evenly around the role\'s average (CONSTANTS.HOLDER_AVG_HEALTH_BY_ROLE): a melee fighter 45%, a ranged marksman 75%', () => {
    // Testa is a melee fighter: average 45%, health between 0% and 90%. 10% of missing health: 1000 × 55% × 10% = 55
    expect(resolveAmount({ ratios: [{ stat: 'holderMissingHealth', coeff: 0.1 }] }, kit, derive(kit, 6, {}) as never, T, undefined, undefined).value).toBeCloseTo(55, 9);
    const amp: Effect = { id: 'a', label: 'a', grade: 'B', type: 'damageAmp', percent: 10, appliesTo: 'all', uptime: 1 };
    const share = (k: ChampionKit, e: Effect) => evaluateEffect(e, testPoint(k)).dO / evaluateEffect(amp, testPoint(k)).dO;
    expect(share(kit, { ...amp, onlyBelowHolderHealthPercent: 60 })).toBeCloseTo(60 / 90, 9);
    expect(share(kit, { ...amp, onlyAboveHolderHealthPercent: 70 })).toBeCloseTo(20 / 90, 9);
    // a ranged marksman: average 75%, between 50% and 100%
    const adc = testKit({ archetype: 'marksman', attackType: 'ranged', attackRange: 550 });
    expect(share(adc, { ...amp, onlyBelowHolderHealthPercent: 60 })).toBeCloseTo(10 / 50, 9);
    expect(share(adc, { ...amp, onlyAboveHolderHealthPercent: 70 })).toBeCloseTo(30 / 50, 9);
    // a scenario that sets the average overrides the role
    expect(evaluateEffect({ ...amp, onlyBelowHolderHealthPercent: 60 }, testPoint(kit, {}, { ...T, holderAvgHealthPercent: 50 })).dO / evaluateEffect(amp, testPoint(kit)).dO).toBeCloseTo(0.6, 9);
  });
  it('damage calculator: all or nothing at the request\'s holder health (default 100%)', async () => {
    const engine = await engineWith([{ ...head(8299, 'Last Stand'), effects: [{ id: 'amp', label: 'Last Stand', grade: 'B', type: 'damageAmp', percent: 10, appliesTo: 'all', uptime: 1, onlyBelowHolderHealthPercent: 60 }] }]);
    const run = (holderHealthPercent?: number) => engine.damageCalc({ championId: 'Testa', level: 1, runes: PAGE(8299), crit: 'none', combo: ['A'], target: { maxHealth: 2000, armor: 100, magicResist: 100 }, ...(holderHealthPercent !== undefined ? { holderHealthPercent } : {}) });
    expect(combo(run())).toEqual([50]);
    expect(combo(run(30))).toEqual([55]);
  });
});

describe('new triggers and ramps', () => {
  const kit = testKit();
  it('firstAttacksAfterCooldown: the first N attacks after each cooldown (fight model) and of the combo', async () => {
    const ef: Effect = { id: 'h', label: 'h', grade: 'B', type: 'damage', damageType: 'true', amount: { base: 10 }, trigger: { kind: 'firstAttacksAfterCooldown', attacks: 3, cooldown: 100 } };
    const pt = testPoint(kit);
    // Testa attacks 5 times in the 10 s fight; a 100 s cooldown is ready in 90 ÷ (90 + 100) of fights, once in it
    const n = Number(evaluateEffect(ef, pt).steps.find((s) => s.label === 'Triggers')!.value);
    expect(n).toBeCloseTo(Math.min(pt.r.attacks, 3 * 90 / 190 * (1 + 1 / (Math.exp(10) - 1))), 2);
    const engine = await engineWith([{ ...head(9923, 'Hail of Blades'), effects: [ef] }]);
    const r = engine.damageCalc({ championId: 'Testa', level: 1, runes: PAGE(9923), crit: 'none', combo: ['A', 'A', 'A', 'A'], target: { maxHealth: 2000, armor: 100, magicResist: 100 } });
    expect(combo(r)).toEqual([60, 60, 60, 50]);
  });
  it('atFullStacks: every hit once the ramp is full (combo), the hits after it fills (fight model)', async () => {
    const ramp = { stacks: 3, hitsPerStack: 1, hits: 'attacks' as const };
    const ef: Effect = { id: 'b', label: 'bolt', grade: 'B', type: 'damage', damageType: 'true', amount: { base: 20 }, trigger: { kind: 'atFullStacks', ramp, on: 'attacks' } };
    const pt = testPoint(kit);
    expect(Number(evaluateEffect(ef, pt).steps.find((s) => s.label === 'Triggers')!.value)).toBeCloseTo(pt.r.attacks - 3, 2);
    const engine = await engineWith([{ ...head(8008, 'Lethal Tempo'), effects: [ef] }]);
    const r = engine.damageCalc({ championId: 'Testa', level: 1, runes: PAGE(8008), crit: 'none', combo: ['A', 'A', 'A', 'A', 'A'], target: { maxHealth: 2000, armor: 100, magicResist: 100 } });
    expect(combo(r)).toEqual([50, 50, 50, 70, 70]);              // 3 stacks before the 4th attack
  });
  it('per-source ramp rates: stacks = attacks × perAttack + damaging casts × perAbility', () => {
    const pt = testPoint(kit);
    const a = rampShare({ stacks: 12, hits: 'attacksOrAbilities', perAttack: 1, perAbility: 2 }, pt.r);
    const b = rampShare({ stacks: 12, hits: 'attacksOrAbilities', hitsPerStack: 1 }, pt.r);
    expect(a.share).toBeCloseTo(b.share, 9);                    // Testa casts nothing: the ability rate does not matter
    const c = rampShare({ stacks: 12, hits: 'attacksOrAbilities', perAttack: 2 }, pt.r);
    expect(c.share).toBeGreaterThan(a.share);
  });
  it('afterHits charge-up: Grasp-like (4 s in combat, then every 4 s) - 2 procs in a 10 s fight, at 4 s and 8 s in the combo', async () => {
    const ef: Effect = { id: 'g', label: 'grasp', grade: 'B', type: 'damage', damageType: 'true', amount: { base: 30 }, trigger: { kind: 'afterHits', hits: 1, from: 'attacks', cooldown: 4, chargeUp: 4 } };
    // Testa (5 attacks in the fight) - without the charge-up the cooldown rule gives 2.9 procs; with it: floor((10 − 4) ÷ 4) + 1 = 2
    expect(Number(evaluateEffect(ef, testPoint(kit)).steps.find((s) => s.label === 'Triggers')!.value)).toBe(2);
    const engine = await engineWith([{ ...head(8437, 'Grasp of the Undying'), effects: [ef] }]);
    const r = engine.damageCalc({ championId: 'Testa', level: 1, runes: PAGE(8437), crit: 'none', combo: Array(9).fill('A'), target: { maxHealth: 2000, armor: 100, magicResist: 100 } });
    // attacks at 0, 1, …, 8 s (1.0 attack speed)
    expect(combo(r)).toEqual([50, 50, 50, 50, 80, 50, 50, 50, 80]);
    expect(r.combo.steps[4].time).toBeCloseTo(4, 9);
  });
});

describe('the combo honours amplifier durations and immobilising casts', () => {
  it('damageAmp.duration: First Strike-like 7% for 3 s from the first hit (attacks at 0-4 s)', async () => {
    const engine = await engineWith([{ ...head(8369, 'First Strike'), effects: [{ id: 'amp', label: 'fs', grade: 'B', type: 'damageAmp', percent: 7, appliesTo: 'all', uptime: 0.3,
      activation: { afterHits: 1, from: 'attacksOrAbilities', includesTrigger: true }, duration: 3 }] }]);
    const r = engine.damageCalc({ championId: 'Testa', level: 1, runes: PAGE(8369), crit: 'none', combo: Array(5).fill('A'), target: { maxHealth: 2000, armor: 100, magicResist: 100 } });
    expect(combo(r)).toEqual([53.5, 53.5, 53.5, 53.5, 50]);
  });
  it('onImmobilize: fires on the cast whose ability immobilises (the kit\'s cc), not on others (the Aftershock bug)', async () => {
    const kit = testKit({ id: 'Stunner', key: 9997, name: 'Stunner', hasImmobilize: true }, { Q: stun, W: { ...stun, slot: 'W', name: 'Poke', cc: undefined } });
    const engine = await engineWith([{ ...head(8439, 'Aftershock'), effects: [{ id: 'boom', label: 'boom', grade: 'B', type: 'damage', damageType: 'true', amount: { base: 40 }, trigger: { kind: 'onImmobilize', cooldown: 20 } }] }], [kit]);
    const r = engine.damageCalc({ championId: 'Stunner', level: 6, ranks: { Q: 1, W: 1 }, runes: PAGE(8439), crit: 'none', combo: ['W', 'Q', 'Q'], target: { maxHealth: 5000, armor: 100, magicResist: 100 } });
    // W 100 × 0.5 = 50; Q 50 + 40 (once: 20 s cooldown); Q 50
    expect(combo(r)).toEqual([50, 90, 50]);
  });
  it('an afterHits proc carried by attacks waits for the next attack, not the next cast (the Ornn Grasp bug)', async () => {
    const kit = testKit({ id: 'Caster', key: 9996, name: 'Caster' }, { Q: { ...stun, cc: undefined } });
    const engine = await engineWith([{ ...head(8437, 'Grasp of the Undying'), effects: [{ id: 'g', label: 'grasp', grade: 'B', type: 'damage', damageType: 'true', amount: { base: 30 }, trigger: { kind: 'afterHits', hits: 1, from: 'attacks', cooldown: 4, chargeUp: 4 } }] }], [kit]);
    // A at 0, 1, 2 s, A at 3 s: the charge is ready at 4 s; Q at 4 s does not spend it, the attack at 5 s does
    const r = engine.damageCalc({ championId: 'Caster', level: 6, ranks: { Q: 1 }, runes: PAGE(8437), crit: 'none', combo: ['A', 'A', 'A', 'A', 'Q', 'A'], target: { maxHealth: 5000, armor: 100, magicResist: 100 } });
    expect(combo(r)).toEqual([50, 50, 50, 50, 50, 80]);
  });
  it('procs with a cooldown re-arm on the combo clock (the Comet / Scorch bug); per-level cooldowns print the value at the level', async () => {
    const kit = testKit({ id: 'Caster', key: 9996, name: 'Caster' }, { Q: { ...stun, cc: undefined } });
    const cds = Array.from({ length: 18 }, (_, i) => (i < 10 ? 20 : 2));
    const engine = await engineWith([{ ...head(8229, 'Arcane Comet'), effects: [{ id: 'c', label: 'comet', grade: 'B', type: 'damage', damageType: 'true', amount: { base: 40 }, trigger: { kind: 'onAbilityHit', cooldown: cds } }] }], [kit]);
    const run = (level: number) => engine.damageCalc({ championId: 'Caster', level, ranks: { Q: 1 }, runes: PAGE(8229), crit: 'none', combo: ['Q', 'Q', 'Q', 'Q'], target: { maxHealth: 5000, armor: 100, magicResist: 100 } });
    // casts at 0, 1, 2, 3 s: a 2 s cooldown (level 11+) fires at 0 and 2 s; a 20 s cooldown (level 10) once
    expect(combo(run(11))).toEqual([90, 50, 90, 50]);
    expect(combo(run(10))).toEqual([90, 50, 50, 50]);
    expect(run(11).runeProcs[0].lines[0].notes).toContain('on ability hit (2 s cooldown)');
  });
  it('requires: hasImmobilize / hasSelfShield / hasDash read the kit flags; unknown is taken as met (noted)', async () => {
    const { unmetRequirement } = await import('../src/index.ts');
    const noCc = testKit({ hasImmobilize: false, hasDash: false });
    expect(unmetRequirement({ hasImmobilize: true }, noCc)).toMatch(/no immobilising crowd control/);
    expect(unmetRequirement({ hasDash: true }, noCc)).toMatch(/no dash or blink/);
    expect(unmetRequirement({ hasImmobilize: true }, testKit())).toBeUndefined();          // flags absent: met
    // hasSelfShield falls back to the kit's own shield parts
    expect(unmetRequirement({ hasSelfShield: true }, testKit())).toMatch(/no shield of its own/);
    const shielder = testKit({}, { W: { ...stun, slot: 'W', cc: undefined, parts: [{ kind: 'shield', base: [100], ratios: [] }] } });
    expect(unmetRequirement({ hasSelfShield: true }, shielder)).toBeUndefined();
    const res = evaluateEffect({ id: 'x', label: 'x', grade: 'B', type: 'damageAmp', percent: 5, appliesTo: 'all', uptime: 1, requires: { hasImmobilize: true } }, testPoint(testKit()));
    expect(res.steps[0]).toMatchObject({ label: 'Condition', value: 'assumed met' });
  });
});

describe.runIf(hasRealKits())('fit references with rune pages (decision 1)', async () => {
  const base = await appData('real');
  const engine = createEngine(base) as ReturnType<typeof createEngine> & { debug: EngineDebug };
  const plain = createEngine({ ...base, runes: undefined, runeModels: undefined, runePages: undefined });
  const mid = findScenario(base.scenarios, 'mid-bruiser');
  it('runes: \'none\' in champion mode reproduces the rune-less engine exactly; a page switches to the runed references', () => {
    const item = base.items.find((i) => i.name === 'Infinity Edge')!.id;
    for (const c of ['Jinx', 'Ahri', 'Ornn']) {
      expect(engine.valueBuild([item], { scenario: mid, championId: c, runes: 'none' }).totals.totalGold).toBeCloseTo(plain.valueBuild([item], { scenario: mid, championId: c }).totals.totalGold, 9);
      expect(engine.championProfile(c, mid, 'none').statFit.attackDamage!.fit).toBeCloseTo(plain.championProfile(c, mid).statFit.attackDamage!.fit, 9);
    }
    // the runed world's references carry the default pages: loadout bags differ, the template (buyers) does not
    const lo0 = engine.debug.loadout('Jinx', mid), lo1 = engine.debug.loadout('Jinx', mid, true);
    expect(lo1.bag.attackSpeedPercent ?? 0).toBeGreaterThan(lo0.bag.attackSpeedPercent ?? 0);
    expect(engine.debug.exchangeRates(mid, true).GPO).not.toBe(engine.debug.exchangeRates(mid).GPO);
    // the generic table is the rune-less one
    expect(engine.tableRows({ scenario: mid }).map((r) => r.totals.totalGold)).toEqual(plain.tableRows({ scenario: mid }).map((r) => r.totals.totalGold));
  });
});
