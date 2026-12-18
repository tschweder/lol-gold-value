// Acceptance test 8: every effect type has a unit test with a hand-computed expected value.
// All tests use "Testa" (see helpers.ts): 100 AD, 5 attacks per fight, 1000 base health, target armor/MR 100 (×0.5),
// reference offense 1000, reference effective health 4000, GPO 100, GPE 50.

import { describe, expect, it } from 'vitest';
import { evaluateEffect, EFFECT_TYPES, cooldownCount, healthWindowShare, rampShare, rotate } from '../src/index.ts';
import type { Effect, AbilityKit } from '../src/index.ts';
import { TEST_SCENARIO as S, testKit, testPoint } from './helpers.ts';

const covered = new Set<string>();
function run(effect: Effect, ...args: Parameters<typeof testPoint>) {
  covered.add(effect.type);
  return evaluateEffect(effect, testPoint(...args));
}
const base = { id: 'e', label: 'effect', grade: 'B' as const };

// One damaging ability for cast-based triggers: 5 s cooldown in a 10 s fight -> 1 + 1 ÷ (e^(5/10) − 1) = 2.5415 casts
// (model.md 4.1); the casting time allows (1 − 0.5) × 10 s ÷ 0.5 s = 10 casts, so nothing is cut.
const casts = (cooldown: number) => 1 + 1 / Math.expm1(cooldown / 10);
const C5 = casts(5);
const Q: AbilityKit = { slot: 'Q', name: 'Bolt', maxRank: 5, cooldown: [5], cost: [0], costType: 'none', isToggle: false, targeting: 'single',
  parts: [{ kind: 'damage', damageType: 'magic', base: [100], ratios: [{ stat: 'ap', coeff: 1 }] }] };

describe('effect: stat', () => {
  it('prices granted stats at uptime', () => {
    // 20 AD × 50% uptime = 10 AD × 35 g = 350 g
    const r = run({ ...base, type: 'stat', stats: { attackDamage: 20 }, uptime: 0.5 }, testKit());
    expect(r.gold).toBeCloseTo(350, 6);
    expect(r.granted).toEqual({ attackDamage: 10 });
  });
  it('multiplies by average stacks', () => {
    // 5 AP × 10 stacks = 50 AP × 20 g = 1000 g
    const r = run({ ...base, type: 'stat', stats: { abilityPower: 5 }, uptime: 1, stacks: { max: 25, average: 10 } }, testKit());
    expect(r.gold).toBeCloseTo(1000, 6);
  });
  it('resolves ratio amounts and the melee / ranged split', () => {
    // 50% of 100 base AD = 50 AD × 35 = 1750 g
    expect(run({ ...base, type: 'stat', stats: { attackDamage: { ratios: [{ stat: 'baseAd', coeff: 0.5 }] } }, uptime: 1 }, testKit()).gold).toBeCloseTo(1750, 6);
    // 20 move speed melee, 10 ranged, × 12 g
    const fx: Effect = { ...base, type: 'stat', stats: { moveSpeedFlat: { base: 20, ranged: 10 } }, uptime: 1 };
    expect(run(fx, testKit()).gold).toBeCloseTo(240, 6);
    expect(run(fx, testKit({ attackType: 'ranged' })).gold).toBeCloseTo(120, 6);
  });
  it('adaptive force: ability power, or 0.6 attack damage per point, whichever the holder has more of', () => {
    const fx: Effect = { ...base, type: 'stat', stats: {}, adaptiveForce: 20, uptime: 1 };
    // Testa is a physical champion with no bonus stats: 20 × 0.6 = 12 AD × 35 g = 420 g
    const ad = run(fx, testKit());
    expect(ad.granted).toEqual({ attackDamage: 12 });
    expect(ad.gold).toBeCloseTo(420, 6);
    // with 50 ability power on the sheet (more than 0 bonus AD): 20 AP × 20 g = 400 g
    const ap = run(fx, testKit(), { abilityPower: 50 });
    expect(ap.granted).toEqual({ abilityPower: 20 });
    expect(ap.gold).toBeCloseTo(400, 6);
  });
  it('in-combat move speed is priced at half the permanent price; other stats of the same effect are not', () => {
    // 40% move speed is not in TEST_PRICES; use flat move speed: 20 × 12 g × 50% uptime × 0.5 = 60 g; 10 AD × 35 = 350 g
    const r = run({ ...base, type: 'stat', stats: { moveSpeedFlat: 20, attackDamage: 20 }, uptime: 0.5, combatOnly: true }, testKit());
    expect(r.gold).toBeCloseTo(60 + 350, 6);
  });
  it('a melee / ranged split works on any number', () => {
    const fx: Effect = { ...base, type: 'stat', stats: { attackDamage: 20 }, uptime: { melee: 0.6, ranged: 0.4 } };
    expect(run(fx, testKit()).gold).toBeCloseTo(12 * 35, 6);
    expect(run(fx, testKit({ attackType: 'ranged' })).gold).toBeCloseTo(8 * 35, 6);
  });
  it('requires: an unmet champion condition makes the effect worth nothing', () => {
    const fx: Effect = { ...base, type: 'stat', stats: { attackDamage: 20 }, uptime: 1, requires: { usesMana: true } };
    const no = run(fx, testKit());
    expect(no.gold).toBe(0);
    expect(no.granted).toBeUndefined();
    expect(no.steps[0]).toMatchObject({ label: 'Requires' });
    expect(run(fx, testKit({ usesMana: true, resource: 'Mana' })).gold).toBeCloseTo(700, 6);
    expect(run({ ...fx, requires: { attackType: 'ranged' } }, testKit()).gold).toBe(0);
    expect(run({ ...fx, requires: { attackType: 'melee' } }, testKit()).gold).toBeCloseTo(700, 6);
    // a heal or shield for an ally somewhere in the kit
    expect(run({ ...fx, requires: { allyHealOrShield: true } }, testKit()).gold).toBe(0);
    const healer = testKit({}, { Q: { ...Q, parts: [{ kind: 'heal', base: [100], ratios: [], recipient: 'ally' }] } });
    expect(run({ ...fx, requires: { allyHealOrShield: true } }, healer).gold).toBeCloseTo(700, 6);
  });
  it('team beneficiary: holder at fit, each ally at the stat price × how much of it a typical ally can use', () => {
    // self 10 AD × 35 = 350; allies 2 × 350 = 700
    const r = run({ ...base, type: 'stat', beneficiary: 'team', stats: { attackDamage: 20 }, uptime: 0.5 }, testKit());
    expect(r.gold).toBeCloseTo(1050, 6);
    expect(r.allyGold).toBeCloseTo(700, 6);
    // ally only: nothing for the holder, nothing added to the holder's sheet
    const a = run({ ...base, type: 'stat', beneficiary: 'ally', stats: { attackDamage: 20 }, uptime: 0.5 }, testKit());
    expect(a.gold).toBeCloseTo(700, 6);
    expect(a.granted).toEqual({});
    // a typical ally uses 40% of the stat (roster-mean fit, supplied by the engine): 2 × 350 × 0.4 = 280
    const point = testPoint(testKit(), {}, S, { allyFit: () => 0.4 });
    expect(evaluateEffect({ ...base, type: 'stat', beneficiary: 'ally', stats: { attackDamage: 20 }, uptime: 0.5 }, point).gold).toBeCloseTo(280, 6);
    // exactly one ally, whatever the scenario says: 350
    expect(run({ ...base, type: 'stat', beneficiary: 'oneAlly', stats: { attackDamage: 20 }, uptime: 0.5 }, testKit()).gold).toBeCloseTo(350, 6);
  });
});

describe('effect: statAmp', () => {
  it('amplifies the total stat on the sheet', () => {
    // 30% of 100 AP = 30 AP × 20 g = 600 g
    const r = run({ ...base, type: 'statAmp', stat: 'abilityPower', percent: 30, scope: 'total' }, testKit(), { abilityPower: 100 });
    expect(r.gold).toBeCloseTo(600, 6);
    expect(r.granted).toEqual({ abilityPower: 30 });
  });
  it('bonus scope ignores base stats', () => {
    // total AD 100 base + 40 bonus: 10% of bonus = 4 AD × 35 = 140; 10% of total = 14 AD × 35 = 490
    expect(run({ ...base, type: 'statAmp', stat: 'attackDamage', percent: 10, scope: 'bonus' }, testKit(), { attackDamage: 40 }).gold).toBeCloseTo(140, 6);
    expect(run({ ...base, type: 'statAmp', stat: 'attackDamage', percent: 10, scope: 'total' }, testKit(), { attackDamage: 40 }).gold).toBeCloseTo(490, 6);
  });
  it('uptime: an amplifier that is only on for part of the fight', () => {
    // 12% of 50 life steal for 40% of the fight = 2.4 points
    expect(run({ ...base, type: 'statAmp', stat: 'lifeStealPercent', percent: 12, scope: 'total', uptime: 0.4 }, testKit(), { lifeStealPercent: 50 }).granted!.lifeStealPercent).toBeCloseTo(2.4, 9);
  });
});

describe('effect: damage', () => {
  it('on-hit proc every third attack, melee and ranged values', () => {
    const fx: Effect = { ...base, type: 'damage', damageType: 'physical', amount: { base: 150, ranged: 120 }, trigger: { kind: 'onHit', everyN: 3 } };
    // 5 attacks ÷ 3 × 150 × 0.5 (100 armor) = 125 damage = 12.5% of 1000 → × 100 g = 1250 g
    const melee = run(fx, testKit());
    expect(melee.dO).toBeCloseTo(125, 6);
    expect(melee.gold).toBeCloseTo(1250, 6);
    // ranged: 120 → 100 damage → 1000 g
    expect(run(fx, testKit({ attackType: 'ranged' })).gold).toBeCloseTo(1000, 6);
  });
  it('missing-health scaling uses the scenario average', () => {
    // +75% at 100% missing health, target at 50% on average → × 1.375: 125 × 1.375 = 171.875
    const r = run({ ...base, type: 'damage', damageType: 'physical', amount: { base: 150 }, trigger: { kind: 'onHit', everyN: 3 }, missingHealthAmp: 0.75 }, testKit());
    expect(r.dO).toBeCloseTo(171.875, 6);
  });
  it('level curves pick the holder level', () => {
    const byLevel = Array.from({ length: 18 }, (_, i) => 100 + i * 10);   // level 6 → 150
    const r = run({ ...base, type: 'damage', damageType: 'true', amount: { base: byLevel }, trigger: { kind: 'oncePerFight' } }, testKit());
    expect(r.dO).toBeCloseTo(150, 6);                                      // true damage: no mitigation
  });
  it('per-second aura with a bonus-health ratio, hitting an area', () => {
    // (20 + 1.5% × 1000 bonus health) = 35 per second × 10 s × 80% uptime × 2 enemies × 0.5 (100 MR) = 280 → 2800 g
    // (an item's area effect counts every enemy in full; the half weight for secondary targets is for kit abilities)
    const r = run({ ...base, type: 'damage', damageType: 'magic', aoe: true, amount: { base: 20, ratios: [{ stat: 'bonusHealth', coeff: 0.015 }] }, trigger: { kind: 'perSecond', uptime: 0.8 } },
      testKit(), { health: 1000 });
    expect(r.dO).toBeCloseTo(280, 6);
    expect(r.gold).toBeCloseTo(2800, 6);
  });
  it('max-health burn applied by abilities is capped by the fight length', () => {
    // 6% of 2000 = 120 per 3 s burn; 2.54 ability hits (fewer than the 10/3 full burns a fight allows) × 0.5 = 60 × 2.54
    const fx: Effect = { ...base, type: 'damage', damageType: 'magic', amount: {}, targetHealth: { stat: 'targetMaxHealth', coeff: 0.06 }, duration: 3, trigger: { kind: 'onAbilityHit', perTarget: true } };
    expect(run(fx, testKit({}, { Q })).dO).toBeCloseTo(60 * C5, 6);
    // with a 1 s cooldown ability there are more hits than burns fit: 10 s ÷ 3 s = 3.33 burns × 120 × 0.5 = 200
    const fast: AbilityKit = { ...Q, cooldown: [1] };
    expect(run(fx, testKit({}, { Q: fast })).dO).toBeCloseTo(200, 6);
  });
  it('current and missing health follow the average target health', () => {
    // 10% current health of a 2000 HP target at 50% = 100, once, magic × 0.5 = 50
    expect(run({ ...base, type: 'damage', damageType: 'magic', amount: {}, targetHealth: { stat: 'targetCurrentHealth', coeff: 0.1 }, trigger: { kind: 'oncePerFight' } }, testKit()).dO).toBeCloseTo(50, 6);
    const at80 = { ...S, target: { ...S.target, avgHealthPercent: 80 } };
    // missing health at 80% average = 400 → 10% = 40 × 0.5 = 20
    expect(run({ ...base, type: 'damage', damageType: 'magic', amount: {}, targetHealth: { stat: 'targetMissingHealth', coeff: 0.1 }, trigger: { kind: 'oncePerFight' } }, testKit(), {}, at80).dO).toBeCloseTo(20, 6);
  });
  it('spellblade: attacks that follow a cast, limited by the cooldown', () => {
    // 200% of 100 base AD = 200. 5 attacks and 2.54 casts in no particular order: 5 × 2.54 ÷ (5 + 2.54) = 1.685 attacks
    // follow a cast (fewer than the 10/1.5 the cooldown allows); × 200 × 0.5
    const woven = 5 * C5 / (5 + C5);
    const r = run({ ...base, type: 'damage', damageType: 'physical', amount: { ratios: [{ stat: 'baseAd', coeff: 2 }] }, trigger: { kind: 'spellblade', cooldown: 1.5 } }, testKit({}, { Q }));
    expect(woven).toBeCloseTo(1.685, 3);
    expect(r.dO).toBeCloseTo(100 * woven, 6);
    // a 6 s cooldown allows 90/96 × (1 + 1 ÷ (e^0.6 − 1)) = 2.08 procs (item cooldowns count like ability cooldowns): more than the 1.685, no limit
    expect(run({ ...base, type: 'damage', damageType: 'physical', amount: { ratios: [{ stat: 'baseAd', coeff: 2 }] }, trigger: { kind: 'spellblade', cooldown: 6 } }, testKit({}, { Q })).dO).toBeCloseTo(100 * woven, 6);
    // a 20 s cooldown: 90/110 × 1.157 = 0.946 procs, fewer than the attacks that follow a cast
    expect(run({ ...base, type: 'damage', damageType: 'physical', amount: { ratios: [{ stat: 'baseAd', coeff: 2 }] }, trigger: { kind: 'spellblade', cooldown: 20 } }, testKit({}, { Q })).dO).toBeCloseTo(100 * (90 / 110) * casts(20), 6);
    // no abilities → no procs
    expect(run({ ...base, type: 'damage', damageType: 'physical', amount: { base: 200 }, trigger: { kind: 'spellblade', cooldown: 1.5 } }, testKit()).dO).toBe(0);
  });
  it('energized: charge from attacks and movement', () => {
    // 0.5 attacks/s × 6 stacks + 300 MS × 50% moving ÷ 24 = 3 + 6.25 = 9.25 stacks/s → 1 + 10 × 9.25 / 100 = 1.925 procs
    // 60 magic × 1.925 × 0.5 = 57.75
    expect(run({ ...base, type: 'damage', damageType: 'magic', amount: { base: 60 }, trigger: { kind: 'energized' } }, testKit()).dO).toBeCloseTo(57.75, 6);
    // +9 stacks per attack: 0.5 × 15 + 6.25 = 13.75 → 2.375 procs → 71.25
    expect(run({ ...base, type: 'damage', damageType: 'magic', amount: { base: 60 }, trigger: { kind: 'energized', extraStacksPerAttack: 9 } }, testKit()).dO).toBeCloseTo(71.25, 6);
  });
  it('on-ultimate procs follow ultimate availability', () => {
    // 180 s ultimate, a fight every 90 s on average → ready in 90 ÷ (90 + 180) = a third of the fights; a second cast
    // inside a 10 s fight practically never comes
    const R: AbilityKit = { slot: 'R', name: 'Nuke', maxRank: 3, cooldown: [180], cost: [0], costType: 'none', isToggle: false, targeting: 'single',
      parts: [{ kind: 'damage', damageType: 'magic', base: [500], ratios: [] }] };
    const r = run({ ...base, type: 'damage', damageType: 'magic', amount: { base: 100 }, trigger: { kind: 'onUltimate' } }, testKit({}, { R }));
    expect(r.dO).toBeCloseTo(100 * casts(180) / 3 * 0.5, 6);
    expect(r.dO).toBeCloseTo(50 / 3, 5);
    // an ultimate without damage parts triggers on cast all the same (regression: Zeke's Convergence on Alistar) ...
    const utility: AbilityKit = { ...R, parts: [], utilityShare: 0.2 };
    expect(run({ ...base, type: 'damage', damageType: 'magic', amount: { base: 100 }, trigger: { kind: 'onUltimate' } }, testKit({}, { R: utility })).dO).toBeCloseTo(50 / 3, 5);
    // ... but an "ultimate" the kit gives nothing at all (a form swap) is not a cast
    expect(run({ ...base, type: 'damage', damageType: 'magic', amount: { base: 100 }, trigger: { kind: 'onUltimate' } }, testKit({}, { R: { ...R, parts: [] } })).dO).toBe(0);
    const selfOnly: AbilityKit = { ...R, parts: [{ kind: 'shield', base: [300], ratios: [], recipient: 'self' }] };
    expect(run({ ...base, type: 'damage', damageType: 'magic', amount: { base: 100 }, trigger: { kind: 'onUltimate' } }, testKit({}, { R: selfOnly })).dO).toBeCloseTo(50 / 3, 5);
    // ... unless the effect needs the ultimate's damage (Malignance)
    expect(run({ ...base, type: 'damage', damageType: 'magic', amount: { base: 100 }, trigger: { kind: 'onUltimate', requiresDamage: true } }, testKit({}, { R: utility })).dO).toBe(0);
    // the effect's own cooldown limits a spammable ultimate: 2 s cooldown → 5.4 casts; a 45 s effect cooldown is ready
    // in 90 ÷ (90 + 45) = two thirds of the fights, once
    const spam: AbilityKit = { ...R, cooldown: [2] };
    expect(run({ ...base, type: 'damage', damageType: 'magic', amount: { base: 100 }, trigger: { kind: 'onUltimate', cooldown: 45 } }, testKit({}, { R: spam })).dO).toBeCloseTo(100 * (2 / 3) * casts(45) * 0.5, 6);
    // no ultimate before level 6
    expect(run({ ...base, type: 'damage', damageType: 'magic', amount: { base: 100 }, trigger: { kind: 'onUltimate' } }, testKit({}, { R }), {}, { ...S, level: 5 }).dO).toBe(0);
    // a toggle ultimate procs once per fight
    const toggle: AbilityKit = { ...R, isToggle: true, cooldown: [2], parts: [{ kind: 'damage', damageType: 'magic', base: [50], ratios: [], perSecond: true }] };
    expect(run({ ...base, type: 'damage', damageType: 'magic', amount: { base: 100 }, trigger: { kind: 'onUltimate' } }, testKit({}, { R: toggle })).dO).toBeCloseTo(50, 6);
  });
  it('item cooldowns: periodic and on-take-damage triggers', () => {
    // The rule of ability cooldowns: ready in fightInterval ÷ (fightInterval + cooldown) of the fights, and then used
    // 1 + 1 ÷ (e^(cooldown ÷ fight) − 1) times in the fight (the first use at once, a second one when the fight lasts)
    expect(cooldownCount(90, S)).toBeCloseTo(0.5 * casts(90), 9);                   // 90 ÷ 180, a second use practically never
    expect(cooldownCount(90, S)).toBeCloseTo(0.5, 3);
    expect(cooldownCount(180, S)).toBeCloseTo(1 / 3, 6);                            // 90 ÷ 270
    expect(cooldownCount(2.5, S)).toBeCloseTo(90 / 92.5 * casts(2.5), 9);           // practically always ready: 4.4 uses, like a 2.5 s ability
    expect(casts(2.5)).toBeCloseTo(4.52, 2);
    expect(cooldownCount(10, S)).toBeCloseTo(0.9 * casts(10), 9);                   // 1.42: no cliff where the cooldown equals the fight
    // 120 s item active: 90 ÷ 210 = 0.4286 uses per fight × 200 true damage = 85.7
    expect(run({ ...base, type: 'damage', damageType: 'true', amount: { base: 200 }, trigger: { kind: 'periodic', cooldown: 120 } }, testKit()).dO).toBeCloseTo(200 * 90 / 210, 2);
    // reflect on being hit: 1.5 hits/s × 10 s = 15 hits × 10 magic × 0.5 = 75
    expect(run({ ...base, type: 'damage', damageType: 'magic', amount: { base: 10 }, trigger: { kind: 'onTakeDamage' } }, testKit()).dO).toBeCloseTo(75, 6);
  });
  it('secondary targets only: the enemies in the area other than the one attacked', () => {
    // scenario: 2 enemies in an area → 1 other enemy. 40% of 100 AD × 5 attacks × 1 × 0.5 = 100
    const fx: Effect = { ...base, type: 'damage', damageType: 'physical', amount: { ratios: [{ stat: 'ad', coeff: 0.4 }] }, trigger: { kind: 'onHit' }, secondaryTargetsOnly: true };
    expect(run(fx, testKit()).dO).toBeCloseTo(100, 6);
    // it follows scenario.targetsHit: a duel gives nothing, three enemies give two (or the cap)
    expect(run(fx, testKit(), {}, { ...S, targetsHit: 1 }).dO).toBe(0);
    expect(run(fx, testKit(), {}, { ...S, targetsHit: 3 }).dO).toBeCloseTo(200, 6);
    expect(run({ ...fx, maxTargets: 1.5 }, testKit(), {}, { ...S, targetsHit: 3 }).dO).toBeCloseTo(150, 6);
  });
  it('on ability hit: per cast or per hit event; an amount can be scaled by a tunable', () => {
    // a damage-over-time ability: 2.54 casts of a 3 s burn = 7.62 s of ticks → 7.62 hit events, but 2.54 casts
    const dot: AbilityKit = { ...Q, parts: [{ kind: 'damage', damageType: 'magic', base: [10], ratios: [], perSecond: true, duration: 3 }] };
    const fx = (perCast: boolean): Effect => ({ ...base, type: 'damage', damageType: 'true', amount: { base: 10 }, trigger: { kind: 'onAbilityHit', perCast } });
    expect(run(fx(false), testKit({}, { Q: dot })).dO).toBeCloseTo(10 * 3 * C5, 6);
    expect(run(fx(true), testKit({}, { Q: dot })).dO).toBeCloseTo(10 * C5, 6);
    const scaled: Effect = { ...base, type: 'damage', damageType: 'true', amount: { base: 100, scale: 0.6 }, trigger: { kind: 'oncePerFight' } };
    expect(run(scaled, testKit()).dO).toBeCloseTo(60, 6);
  });
  it('can crit', () => {
    // 50% crit, 200% crit damage → × 1.5: 100 × 1.5 = 150 true
    expect(run({ ...base, type: 'damage', damageType: 'true', amount: { base: 100 }, trigger: { kind: 'oncePerFight' }, canCrit: true }, testKit(), { critChancePercent: 50 }).dO).toBeCloseTo(150, 6);
  });
});

describe('effect: damageAmp', () => {
  it('amplifies the matching share of damage', () => {
    // Testa with Bolt and 0 AP: attacks 100 × 5 × 0.5 = 250, Bolt 100 × 2.54 casts × 0.5 = 50 × 2.54
    const kit = testKit({}, { Q });
    expect(run({ ...base, type: 'damageAmp', percent: 10, appliesTo: 'all', uptime: 1 }, kit).dO).toBeCloseTo(0.1 * (250 + 50 * C5), 6);
    expect(run({ ...base, type: 'damageAmp', percent: 10, appliesTo: 'attacks', uptime: 1 }, kit).dO).toBeCloseTo(25, 6);
    expect(run({ ...base, type: 'damageAmp', percent: 10, appliesTo: 'abilities', uptime: 1 }, kit).dO).toBeCloseTo(5 * C5, 6);
    expect(run({ ...base, type: 'damageAmp', percent: 10, appliesTo: 'magic', uptime: 0.5 }, kit).dO).toBeCloseTo(2.5 * C5, 6);
    expect(run({ ...base, type: 'damageAmp', percent: 10, appliesTo: 'physical', uptime: 1 }, kit).gold).toBeCloseTo(250, 6);   // 25 damage = 2.5% → 250 g
  });
  it('crit amplifiers only touch the crit share', () => {
    // 50% crit: attacks deal 100 × 5 × 1.5 × 0.5 = 375, of which crits 100 × 5 × 0.5 × 2 × 0.5 = 250 → 10% = 25
    expect(run({ ...base, type: 'damageAmp', percent: 10, appliesTo: 'crits', uptime: 1 }, testKit(), { critChancePercent: 50 }).dO).toBeCloseTo(25, 6);
  });
  it('health windows', () => {
    expect(healthWindowShare(S, 40)).toBeCloseTo(0.4, 9);               // target health spread evenly over 0..100%
    expect(healthWindowShare(S, undefined, 70)).toBeCloseTo(0.3, 9);
    expect(healthWindowShare({ ...S, target: { ...S.target, avgHealthPercent: 80 } }, 70)).toBeCloseTo(0.25, 9);   // spread over 60..100%
    // execute-style amp below 40%: 250 × 20% × 0.4 = 20
    expect(run({ ...base, type: 'damageAmp', percent: 20, appliesTo: 'all', uptime: 1, onlyBelowTargetHealthPercent: 40 }, testKit()).dO).toBeCloseTo(20, 6);
  });
  it('ally amplifier: percent of a typical ally\'s damage', () => {
    // 8% × 100 g per 1% × 2 allies = 1600 g, nothing for the holder
    const r = run({ ...base, type: 'damageAmp', beneficiary: 'ally', percent: 8, appliesTo: 'all', uptime: 1 }, testKit());
    expect(r.gold).toBeCloseTo(1600, 6);
    expect(r.dO).toBe(0);
  });
  it('ally amplifier respects appliesTo: only the matching share of a typical ally\'s damage (regression: Abyssal Mask)', () => {
    // 12% more magic damage, 30% of a typical ally's damage is magic (roster mean supplied by the engine):
    // 12 × 0.3 × 100 g × 2 allies = 720 g - not the 2400 g of "12% of everything"
    const point = testPoint(testKit(), {}, S, { ally: { rawHealth: 2000, damageShare: { all: 1, magic: 0.3, physical: 0.6 } } });
    const magic = evaluateEffect({ ...base, type: 'damageAmp', beneficiary: 'ally', percent: 12, appliesTo: 'magic', uptime: 1 }, point);
    expect(magic.gold).toBeCloseTo(720, 6);
    expect(evaluateEffect({ ...base, type: 'damageAmp', beneficiary: 'ally', percent: 12, appliesTo: 'physical', uptime: 1 }, point).gold).toBeCloseTo(1440, 6);
    expect(evaluateEffect({ ...base, type: 'damageAmp', beneficiary: 'ally', percent: 12, appliesTo: 'all', uptime: 1 }, point).gold).toBeCloseTo(2400, 6);
    // without roster data the fallback share for "magic" is one half
    expect(run({ ...base, type: 'damageAmp', beneficiary: 'ally', percent: 12, appliesTo: 'magic', uptime: 1 }, testKit()).gold).toBeCloseTo(1200, 6);
  });
});

describe('effect: penetration', () => {
  it('lethality against 100 armor', () => {
    // armor 100 → 80: multiplier 0.5 → 100/180; attacks 250 → 277.78: +27.78 damage → 277.8 g
    const r = run({ ...base, type: 'penetration', kind: 'lethality', amount: 20, uptime: 1 }, testKit());
    expect(r.dO).toBeCloseTo(250 * (100 / 180 / 0.5 - 1), 6);
    expect(r.gold).toBeCloseTo(277.7778, 3);
  });
  it('percent armor shred, shared with allies', () => {
    // armor 100 → 76: multiplier 100/176 = 0.56818 (+13.636%); holder +34.09 damage = 340.9 g
    // allies: 13.636% × 50% physical × 50% on the debuffed target = 3.409% × 100 g × 2 allies = 681.8 g
    const r = run({ ...base, type: 'penetration', kind: 'armorShredPercent', amount: 24, uptime: 1, sharedWithAllies: true }, testKit());
    expect(r.dO).toBeCloseTo(250 * (100 / 176 / 0.5 - 1), 6);
    expect(r.allyGold).toBeCloseTo(681.818, 2);
    expect(r.gold).toBeCloseTo(340.909 + 681.818, 2);
  });
  it('magic resist shred does nothing for a champion without magic damage, uptime scales', () => {
    expect(run({ ...base, type: 'penetration', kind: 'mrShredFlat', amount: 10, uptime: 1 }, testKit()).dO).toBeCloseTo(0, 9);
    // Bolt: 50 × 2.54 magic damage; MR 100 → 90: × (100/190)/0.5; at 30% uptime
    const r = run({ ...base, type: 'penetration', kind: 'mrShredFlat', amount: 10, uptime: 0.3 }, testKit({}, { Q }));
    expect(r.dO).toBeCloseTo(50 * C5 * (100 / 190 / 0.5 - 1) * 0.3, 6);
  });
});

describe('effect: heal', () => {
  it('heal on hit becomes effective health', () => {
    // 3 health × 5 attacks = 15 health × 2 (100 armor and MR vs a 50/50 mix) = 30 effective health = 0.75% of 4000 → 37.5 g
    const r = run({ ...base, type: 'heal', amount: { base: 3 }, trigger: { kind: 'onHit' } }, testKit());
    expect(r.dE).toBeCloseTo(30, 6);
    expect(r.gold).toBeCloseTo(37.5, 6);
  });
  it('percent of damage dealt, effectiveness, heal and shield power', () => {
    // 10% of 250 damage = 25 health → 50 effective health
    expect(run({ ...base, type: 'heal', amount: {}, trigger: { kind: 'always' }, percentOfDamageDealt: 10 }, testKit()).dE).toBeCloseTo(50, 6);
    // 100 health once, 60% useful, +20% heal and shield power → 72 health → 144 effective health
    expect(run({ ...base, type: 'heal', amount: { base: 100 }, trigger: { kind: 'oncePerFight' }, effectiveness: 0.6 }, testKit(), { healShieldPowerPercent: 20 }).dE).toBeCloseTo(144, 6);
  });
});

describe('effect: shield', () => {
  const lifeline: Effect = { ...base, type: 'shield', amount: { ratios: [{ stat: 'bonusHealth', coeff: 0.6 }] }, trigger: { kind: 'onTakeDamage', cooldown: 90 } };
  it('a shield on a 90 s cooldown is ready in half of the fights', () => {
    // 60% of 1000 bonus health = 600 × 90 ÷ (90 + 90) = 300 × 2 = 600 effective health = 15% of 4000 → 750 g
    const r = run(lifeline, testKit(), { health: 1000 });
    expect(r.dE).toBeCloseTo(600 * casts(90), 6);      // a second trigger inside one 10 s fight practically never comes (× 1.0001)
    expect(r.gold).toBeCloseTo(750, 0);
  });
  it('lifeline trigger: used in the first fight in which it is ready and the holder drops low', () => {
    // One use per (cooldown + the wait for a fight that triggers it = interval ÷ chance): per fight
    // chance × I ÷ (I + chance × cooldown) = 0.5 × 90 ÷ (90 + 45) = 1/3. 600 shield × 1/3 × 80% absorbed = 160 → × 2 = 320
    const fx: Effect = { ...base, type: 'shield', amount: { base: 600 }, trigger: { kind: 'lifeline', cooldown: 90, chance: 0.5 }, effectiveness: 0.8 };
    expect(run(fx, testKit()).dE).toBeCloseTo(320, 6);
    // a 180 s cooldown: 0.5 × 90 ÷ (90 + 90) = 0.25 → 240
    expect(run({ ...fx, trigger: { kind: 'lifeline', cooldown: 180, chance: 0.5 } }, testKit()).dE).toBeCloseTo(240, 6);
    // no cooldown: it triggers in half of the fights
    expect(run({ ...fx, trigger: { kind: 'lifeline', cooldown: 0, chance: 0.5 } }, testKit()).dE).toBeCloseTo(480, 6);
  });
  it('short shields count for less', () => {
    // a 1 s shield is half used (2 s under fire needed)
    expect(run({ ...lifeline, duration: 1 }, testKit(), { health: 1000 }).dE).toBeCloseTo(300 * casts(90), 6);
    expect(run({ ...lifeline, duration: 4.5 }, testKit(), { health: 1000 }).dE).toBeCloseTo(600 * casts(90), 6);
  });
  it('shield for allies: share of a typical ally\'s fight health', () => {
    // 300 health = 15% of 2000 → × 50 g × 2 allies = 1500 g; nothing for the holder
    const r = run({ ...base, type: 'shield', beneficiary: 'ally', amount: { base: 300 }, trigger: { kind: 'oncePerFight' } }, testKit());
    expect(r.gold).toBeCloseTo(1500, 6);
    expect(r.dE).toBe(0);
  });
});

describe('effect: healingGiven', () => {
  // an ally heal of 100 on a 5 s cooldown: 2.54 casts → 254 health given to allies per fight
  const mend: AbilityKit = { ...Q, parts: [{ kind: 'heal', base: [100], ratios: [], recipient: 'ally' }] };
  const fx: Effect = { ...base, type: 'healingGiven', percent: 30, uptime: 0.5 };
  it('amplifies the healing and shielding the kit gives to allies, not what it does for the holder', () => {
    // 254.15 × 30% × 50% uptime = 38.1 health more for allies; at 1 damage-equivalent per point (the test point's weight)
    // = 38.1 output = 3.81% of 1000 → 381 g
    const r = run(fx, testKit({}, { Q: mend }));
    expect(r.dO).toBeCloseTo(100 * C5 * 0.3 * 0.5, 6);
    expect(r.gold).toBeCloseTo(100 * C5 * 0.15 / 1000 * 100 * 100, 6);
    expect(r.dE).toBe(0);
    // a self heal is not amplified, and a champion without heals gets nothing
    const selfMend: AbilityKit = { ...Q, parts: [{ kind: 'heal', base: [100], ratios: [], recipient: 'self' }] };
    expect(run(fx, testKit({}, { Q: selfMend })).gold).toBe(0);
    expect(run(fx, testKit()).gold).toBe(0);
  });
  it('converts at the ally-heal weight the engine sets (health for an ally at the health price)', () => {
    // with 0.5 damage-equivalents per healed point the same heal is worth half
    const kit = testKit({}, { Q: mend });
    const half = evaluateEffect(fx, { ...testPoint(kit), r: rotate(kit, S.level, {}, S, { allyHealWeight: 0.5 }), allyHealWeight: 0.5 });
    expect(half.dO).toBeCloseTo(100 * C5 * 0.15 * 0.5, 6);
  });
});

describe('effect: damageReduction', () => {
  it('percent reduction of basic attacks', () => {
    // attacks are 70% of incoming physical: physical intake × 0.93. intake 0.5×0.5×0.93 + 0.5×0.5 = 0.4825
    // E = 1000 / 0.4825 = 2072.54 vs 2000 → +72.54
    const r = run({ ...base, type: 'damageReduction', percent: 10, appliesTo: 'attacks', uptime: 1 }, testKit());
    expect(r.dE).toBeCloseTo(1000 / 0.4825 - 2000, 6);
    expect(r.gold).toBeCloseTo((1000 / 0.4825 - 2000) / 4000 * 100 * 50, 6);
  });
  it('all damage, half uptime: the damage taken falls by percent × uptime (regression: not linear in effective health)', () => {
    // 20% less of everything for half of the incoming damage = 10% less damage: E = 2000 / 0.9 = 2222.2 → +222.2
    // (the old rule, half of the gain of a permanent 20% = 250, overstated it)
    expect(run({ ...base, type: 'damageReduction', percent: 20, appliesTo: 'all', uptime: 0.5 }, testKit()).dE).toBeCloseTo(2000 / 0.9 - 2000, 6);
    // the backlog's example: 35% for 20% of a fight is +7.5% effective health, not +10.8%
    expect(run({ ...base, type: 'damageReduction', percent: 35, appliesTo: 'all', uptime: 0.2 }, testKit()).dE / 2000).toBeCloseTo(1 / 0.93 - 1, 9);
    // melee / ranged split of the percentage
    const split: Effect = { ...base, type: 'damageReduction', percent: { melee: 35, ranged: 25 }, appliesTo: 'all', uptime: 0.2 };
    expect(run(split, testKit({ attackType: 'ranged' })).dE / 2000).toBeCloseTo(1 / 0.95 - 1, 9);
    // for allies: the same relative gain × GPE × allies = 7.527% × 50 × 2
    expect(run({ ...base, type: 'damageReduction', beneficiary: 'ally', percent: 35, appliesTo: 'all', uptime: 0.2 }, testKit()).gold).toBeCloseTo((1 / 0.93 - 1) * 100 * 50 * 2, 6);
  });
  it('flat reduction per hit', () => {
    // 15 hits per fight × 35% attacks (50% physical × 70%) = 5.25 hits × 10 × 2 = 105 effective health
    expect(run({ ...base, type: 'damageReduction', flatPerHit: { base: 10 }, appliesTo: 'attacks', uptime: 1 }, testKit()).dE).toBeCloseTo(105, 6);
  });
});

describe('effect: healingReceived', () => {
  it('enlarges what the holder receives, not what the holder gives', () => {
    // 10% life steal on 250 attack damage = 25 health, plus 150 from other sources: 25% of 175 = 43.75 health × 2 = 87.5
    const fx: Effect = { ...base, type: 'healingReceived', percent: 25, externalHealing: 150 };
    expect(run(fx, testKit(), { lifeStealPercent: 10 }).dE).toBeCloseTo(87.5, 6);
    // a kit that only heals allies gets nothing beyond the external healing: 25% × 150 × 2 = 75
    const healer = testKit({}, { Q: { ...Q, parts: [{ kind: 'heal', base: [100], ratios: [], recipient: 'ally' }] } });
    expect(run(fx, healer).dE).toBeCloseTo(75, 6);
    expect(run(fx, healer).dO).toBe(0);
  });
});

describe('effect: manaCost', () => {
  it('a genuine cost: negative for a champion who runs out of mana, zero with mana to spare or without mana', () => {
    const fx: Effect = { ...base, type: 'manaCost', isCost: true, percentMore: 100, uptime: 1 };
    const baseStats = testKit().base;
    const costly: AbilityKit = { ...Q, cost: [100], costType: 'mana' };
    // 2.54 casts × 100 mana = 254; pool 400 → fights start with 80 / 160 / 240 / 320 mana. Doubling the cost makes it worse.
    const poor = testKit({ usesMana: true, resource: 'Mana', base: { ...baseStats, mana: [400, 0] } }, { Q: costly });
    const r = run(fx, poor);
    expect(r.dO).toBeLessThan(0);
    expect(r.gold).toBeLessThan(0);
    // by hand: casts affordable = min(2.5415, mana ÷ cost) averaged over the four states
    const avg = (cost: number) => [80, 160, 240, 320].reduce((t, m) => t + Math.min(C5, m / cost), 0) / 4;
    expect(r.dO).toBeCloseTo((avg(200) - avg(100)) * 50, 6);
    // a rich champion (pool 4000) pays nothing
    expect(run(fx, testKit({ usesMana: true, resource: 'Mana', base: { ...baseStats, mana: [4000, 0] } }, { Q: costly })).gold).toBeCloseTo(0, 9);
    expect(run(fx, testKit({}, { Q: costly })).gold).toBe(0);
  });
});

describe('effect: cooldownRefund', () => {
  const R: AbilityKit = { slot: 'R', name: 'Nuke', maxRank: 3, cooldown: [180], cost: [0], costType: 'none', isToggle: false, targeting: 'single',
    parts: [{ kind: 'damage', damageType: 'magic', base: [500], ratios: [] }] };
  it('ultimate refund once per fight', () => {
    // one refund of 20% per 90 s: cooldown 180 → 180 / (1 + 0.2 × 180/90) = 128.571 s
    // availability 90 ÷ 270 = 0.3333 → 90 ÷ 218.57 = 0.4118 (a second cast inside the fight practically never comes):
    // ΔO = 0.0784 × 500 × 0.5 = 19.6
    const r = run({ ...base, type: 'cooldownRefund', ability: 'ultimate', percent: 20, trigger: { kind: 'oncePerFight' } }, testKit({}, { R }));
    expect(r.dO).toBeCloseTo((90 / (90 + 180 / 1.4) * casts(180 / 1.4) - casts(180) / 3) * 250, 6);
    expect(r.dO).toBeCloseTo(19.608, 3);
    // a refund is also worth something on an ultimate with a cooldown below the time between fights (regression:
    // Axiom Arc was worth 2 g on every 80 s ultimate)
    const short: AbilityKit = { ...R, cooldown: [80] };
    expect(run({ ...base, type: 'cooldownRefund', ability: 'ultimate', percent: 20, trigger: { kind: 'oncePerFight' } }, testKit({}, { R: short })).dO).toBeGreaterThan(10);
  });
  it('is worth nothing when the ultimate is a toggle', () => {
    const toggle: AbilityKit = { ...R, isToggle: true, cooldown: [2], parts: [{ kind: 'damage', damageType: 'magic', base: [50], ratios: [], perSecond: true }] };
    expect(run({ ...base, type: 'cooldownRefund', ability: 'ultimate', percent: 20, trigger: { kind: 'oncePerFight' } }, testKit({}, { R: toggle })).dO).toBeCloseTo(0, 9);
  });
  it('basic ability refund on hit', () => {
    // 0.5 attacks per second × 1 s refund: Bolt cooldown 5 s → 5 / (1 + 0.5 × 1/5 × 5) = 3.3333 s → 3.53 casts instead of 2.54
    const kit = testKit({}, { Q });
    const r = run({ ...base, type: 'cooldownRefund', ability: 'basic', seconds: 1, trigger: { kind: 'onHit' } }, kit);
    expect(r.dO).toBeCloseTo(50 * (casts(10 / 3) - C5), 6);
  });
  it('a refund never has a negative value (regression: Navori Flickerblade)', () => {
    // The kit that broke the old rotation: a mana user, attacking most of the fight, with a strong spell, a weak spell
    // and a spell that deals no damage. Shorter cooldowns used to scale every cast down and shift mana to the useless one.
    const b = testKit().base;
    const strong: AbilityKit = { ...Q, cooldown: [6], cost: [60], costType: 'mana', parts: [{ kind: 'damage', damageType: 'magic', base: [300], ratios: [] }] };
    const weak: AbilityKit = { ...Q, slot: 'E', cooldown: [3], cost: [40], costType: 'mana', parts: [{ kind: 'damage', damageType: 'magic', base: [40], ratios: [] }] };
    const wall: AbilityKit = { ...Q, slot: 'W', cooldown: [4], cost: [100], costType: 'mana', parts: [] };
    for (const autoUptime of [0.25, 0.6, 0.9]) for (const mana of [200, 500, 2000]) {
      const kit = testKit({ usesMana: true, resource: 'Mana', autoUptime, base: { ...b, mana: [mana, 0] } }, { Q: strong, W: wall, E: weak });
      for (const percent of [5, 15, 40]) {
        const r = run({ ...base, type: 'cooldownRefund', ability: 'basic', percent, trigger: { kind: 'onHit' } }, kit);
        expect(r.dO, `uptime ${autoUptime}, mana ${mana}, ${percent}%`).toBeGreaterThanOrEqual(-1e-9);
        expect(r.gold).toBeGreaterThanOrEqual(-1e-9);
      }
    }
  });
});

describe('effect: resource', () => {
  const manaKit = testKit({ usesMana: true, resource: 'Mana', base: { ...testKit().base, mana: [1000, 0] } });
  it('mana restored is priced as the maximum mana that would supply it', () => {
    // 150 mana per fight ÷ 0.5 (average share of the pool a fight starts with) = 300 mana × 1 g = 300 g
    expect(run({ ...base, type: 'resource', manaRestore: { base: 150 }, trigger: { kind: 'oncePerFight' } }, manaKit).gold).toBeCloseTo(300, 6);
    // per-second restores run for the whole 90 s between fights: 1 × 90 = 90 mana → 180 mana-equivalent → 180 g
    expect(run({ ...base, type: 'resource', manaRestore: { base: 1 }, trigger: { kind: 'perSecond', uptime: 1 } }, manaKit).gold).toBeCloseTo(180, 6);
    // only part of the restore is useful
    expect(run({ ...base, type: 'resource', manaRestore: { base: 150 }, trigger: { kind: 'oncePerFight' }, effectiveness: 0.5 }, manaKit).gold).toBeCloseTo(150, 6);
  });
  it('is worth nothing without mana', () => {
    expect(run({ ...base, type: 'resource', manaRestore: { base: 100 }, trigger: { kind: 'oncePerFight' } }, testKit()).gold).toBe(0);
  });
});

describe('effect: gold, utility, ignored', () => {
  it('gold income', () => {
    // 10 g per minute × 15 minutes held + 50 flat = 200 g
    expect(run({ ...base, grade: 'A', type: 'gold', perMinute: 10, flat: 50 }, testKit()).gold).toBeCloseTo(200, 6);
  });
  it('utility estimate, melee / ranged restriction', () => {
    const fx: Effect = { ...base, grade: 'C', type: 'utility', kind: 'stasis', estimateGold: 600, rationale: 'A rationale that ties the number to something priced.' };
    expect(run(fx, testKit()).gold).toBe(600);
    expect(run({ ...fx, appliesTo: 'ranged' }, testKit()).gold).toBe(0);
    expect(run({ ...fx, appliesTo: 'ranged' }, testKit({ attackType: 'ranged' })).gold).toBe(600);
  });
  it('ignored effects are worth nothing and say why', () => {
    const r = run({ ...base, type: 'ignored', reason: 'Minion-only.' }, testKit());
    expect(r.gold).toBe(0);
    expect(r.steps[0].value).toBe('Minion-only.');
  });
});

describe('effect: tunables and steps', () => {
  it('resolves tunable references and reports which were used', () => {
    const fx: Effect = { ...base, type: 'stat', stats: { attackDamage: 20 }, uptime: { $t: 'up' } };
    const tunables = { up: { label: 'Uptime', default: 0.5, min: 0, max: 1, step: 0.05 }, other: { label: 'Other', default: 1, min: 0, max: 1, step: 0.1 } };
    const d = evaluateEffect(fx, testPoint(testKit(), {}, S, { tunables }));
    expect(d.gold).toBeCloseTo(350, 6);
    expect(d.tunablesUsed).toEqual(['up']);
    const o = evaluateEffect(fx, testPoint(testKit(), {}, S, { tunables, tunableValues: { up: 1 } }));
    expect(o.gold).toBeCloseTo(700, 6);
  });
  it('every valued effect ends with a gold step and explains itself', () => {
    const r = run({ ...base, type: 'damage', damageType: 'physical', amount: { base: 150 }, trigger: { kind: 'onHit', everyN: 3 } }, testKit());
    expect(r.steps.length).toBeGreaterThanOrEqual(4);
    expect(r.steps[r.steps.length - 1]).toMatchObject({ label: 'Gold value', value: 1250, unit: 'g' });
  });
});

describe('coverage', () => {
  it('every effect type in the schema has a unit test above', () => {
    expect([...covered].sort()).toEqual([...EFFECT_TYPES].sort());
  });
});
