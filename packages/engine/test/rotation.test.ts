// Unit tests of the rotation model (SPEC §6.1) with hand-computed values, on "Testa" (see helpers.ts).

import { describe, expect, it } from 'vitest';
import { abilityRanks, allocateCasts, availabilityOf, castsInFight, growthFactor, mitigationMultiplier, rotate } from '../src/index.ts';
import type { AbilityKit } from '../src/index.ts';
import { TEST_SCENARIO as S, testKit } from './helpers.ts';

/** Casts in a 10 s fight of something cast at the start and again every `cooldown` seconds: 1 + 1 ÷ (e^(cooldown ÷ 10) − 1). */
const casts = (cooldown: number) => 1 + 1 / Math.expm1(cooldown / 10);
const C5 = casts(5);
const Q: AbilityKit = { slot: 'Q', name: 'Bolt', maxRank: 5, cooldown: [5], cost: [0], costType: 'none', isToggle: false, targeting: 'single',
  parts: [{ kind: 'damage', damageType: 'magic', base: [100], ratios: [{ stat: 'ap', coeff: 1 }] }] };
const R: AbilityKit = { slot: 'R', name: 'Nuke', maxRank: 3, cooldown: [180], cost: [0], costType: 'none', isToggle: false, targeting: 'single',
  parts: [{ kind: 'damage', damageType: 'magic', base: [500], ratios: [] }] };

describe('mitigation', () => {
  it('order of operations: flat reduction, % reduction, % penetration, flat penetration', () => {
    expect(mitigationMultiplier(100, 0, 0, 0, 0)).toBeCloseTo(0.5, 12);
    // 100 armor − 10 flat = 90; × 0.8 (20% shred) = 72; × 0.7 (30% pen) = 50.4; − 10.4 lethality = 40 → 100/140
    expect(mitigationMultiplier(100, 20, 10, 30, 10.4)).toBeCloseTo(100 / 140, 12);
  });
  it('penetration cannot go below zero, flat reduction can', () => {
    expect(mitigationMultiplier(20, 0, 0, 0, 50)).toBe(1);
    // −20 armor: 2 − 100/120
    expect(mitigationMultiplier(10, 0, 30, 0, 0)).toBeCloseTo(2 - 100 / 120, 12);
    // percent effects are ignored at or below zero armor
    expect(mitigationMultiplier(10, 50, 30, 50, 0)).toBeCloseTo(2 - 100 / 120, 12);
  });
});

describe('levels and ranks', () => {
  it('growth curve', () => {
    expect(growthFactor(1)).toBe(0);
    expect(growthFactor(18)).toBeCloseTo(17 * (0.7025 + 0.0175 * 17), 12);     // = 17 growths at level 18
    expect(growthFactor(18)).toBeCloseTo(17, 9);
  });
  it('skill order: R at 6/11/16, first basic ability maxed first', () => {
    const kit = testKit({}, {
      Q: { ...Q, cooldown: [5, 5, 5, 5, 5], parts: [{ kind: 'damage', damageType: 'magic', base: [50, 100, 150, 200, 250], ratios: [] }] },
      W: { ...Q, slot: 'W', cooldown: [10, 10, 10, 10, 10], parts: [{ kind: 'damage', damageType: 'magic', base: [50, 60, 70, 80, 90], ratios: [] }] },
      E: { ...Q, slot: 'E', cooldown: [10, 10, 10, 10, 10], parts: [] },
      R,
    });
    expect(abilityRanks(kit, 1)).toEqual({ Q: 1, W: 0, E: 0, R: 0 });
    expect(abilityRanks(kit, 3)).toEqual({ Q: 1, W: 1, E: 1, R: 0 });
    expect(abilityRanks(kit, 6)).toEqual({ Q: 3, W: 1, E: 1, R: 1 });
    expect(abilityRanks(kit, 11)).toEqual({ Q: 5, W: 3, E: 1, R: 2 });
    expect(abilityRanks(kit, 16)).toEqual({ Q: 5, W: 5, E: 3, R: 3 });
    expect(abilityRanks(kit, 18)).toEqual({ Q: 5, W: 5, E: 5, R: 3 });
  });
});

describe('offense', () => {
  it('basic attacks: attack speed × uptime × fight, expected crit, target armor', () => {
    const r = rotate(testKit(), 6, {}, S);
    expect(r.attacks).toBe(5);
    expect(r.O).toBeCloseTo(100 * 5 * 0.5, 9);                      // 250
    // 50% bonus attack speed, 50% crit, +20 AD: 1.5 × 0.5 × 10 = 7.5 attacks × 120 × 1.5 × 0.5 = 675
    const r2 = rotate(testKit(), 6, { attackSpeedPercent: 50, critChancePercent: 50, attackDamage: 20 }, S);
    expect(r2.attacks).toBeCloseTo(7.5, 9);
    expect(r2.O).toBeCloseTo(675, 9);
    // crit chance caps at 100%, attack speed at 2.5
    expect(rotate(testKit(), 6, { critChancePercent: 140 }, S).O).toBeCloseTo(rotate(testKit(), 6, { critChancePercent: 100 }, S).O, 9);
    expect(rotate(testKit(), 6, { attackSpeedPercent: 400 }, S).attacks).toBeCloseTo(2.5 * 0.5 * 10, 9);
  });
  it('ability casts: 1 + 1 ÷ (e^(cooldown ÷ fight) − 1), haste', () => {
    expect(castsInFight(5, 10)).toBeCloseTo(2.5415, 4);              // cast at the start, again every 5 s, fight of about 10 s
    expect(castsInFight(1, 10)).toBeCloseTo(10.508, 3);              // short cooldowns: about fight ÷ cooldown + 0.5
    expect(castsInFight(20, 10)).toBeCloseTo(1.1565, 4);             // long cooldowns: the second cast rarely comes
    expect(castsInFight(200, 10)).toBeCloseTo(1, 6);
    const kit = testKit({}, { Q });
    const r = rotate(kit, 6, { abilityPower: 100 }, S);
    // 2.54 casts wanted, 10 fit in the casting time; each (100 + 100 AP) × 0.5
    expect(r.abilities.Q.casts).toBeCloseTo(C5, 9);
    expect(r.bySource.Q).toBeCloseTo(200 * C5 * 0.5, 9);
    // 100 ability haste halves the cooldown
    const h = rotate(kit, 6, { abilityPower: 100, abilityHaste: 100 }, S);
    expect(h.abilities.Q.cooldown).toBeCloseTo(2.5, 9);
    expect(h.abilities.Q.casts).toBeCloseTo(casts(2.5), 9);
    // basic ability haste counts for Q, ultimate haste does not
    expect(rotate(kit, 6, { basicAbilityHaste: 100 }, S).abilities.Q.cooldown).toBeCloseTo(2.5, 9);
    expect(rotate(kit, 6, { ultimateHaste: 100 }, S).abilities.Q.cooldown).toBeCloseTo(5, 9);
  });
  it('casting time: free while not attacking; beyond that a cast must be worth more than the attacks it replaces', () => {
    // Testa attacking 90% of the fight: 1 s ÷ 0.5 s = 2 free casts. One attack is 100 AD × 0.5 = 50 damage and
    // Testa attacks once per second, so half a second of attacking is worth 25.
    const strong: AbilityKit = { ...Q, cooldown: [2], parts: [{ kind: 'damage', damageType: 'true', base: [100], ratios: [] }] };   // 5.52 casts wanted, 100 each
    const weak: AbilityKit = { ...Q, slot: 'W', cooldown: [2], parts: [{ kind: 'damage', damageType: 'true', base: [10], ratios: [] }] };   // 10 each: not worth an attack
    const r = rotate(testKit({ autoUptime: 0.9 }, { Q: strong, W: weak }), 6, {}, S);
    expect(r.abilities.Q.casts).toBeCloseTo(casts(2), 9);          // all of them: 2 free, the rest at the cost of attacks
    expect(r.abilities.W.casts).toBe(0);                            // never worth 25 damage of attacks
    expect(r.attacks).toBeCloseTo(9 - (casts(2) - 2) * 0.5, 9);     // 9 s of attacking minus the extra casts
    // with plenty of casting time the weak spell is cast too
    const idle = rotate(testKit({ autoUptime: 0.2 }, { Q: strong, W: weak }), 6, {}, S);
    expect(idle.abilities.W.casts).toBeCloseTo(casts(2), 9);
    expect(idle.attacks).toBeCloseTo(2, 9);
    // the allocation itself: values 100 and 60, one free slot, extra casts cost 70 → the 100 is cast twice, the 60 not
    const a = allocateCasts([{ value: 100, mana: 0, wanted: 2, timed: true }, { value: 60, mana: 0, wanted: 2, timed: true }], 1, 5, 70, Infinity);
    expect(a.x).toEqual([2, 0]);
    expect(a.extra).toBe(1);
  });
  it('the cast allocation is an exact optimum under a time and a mana limit', () => {
    // A: 100 damage for 100 mana, B: 60 damage for 10 mana; one cast slot, 50 mana.
    // Best mix: 0.444 A + 0.556 B (uses the slot and the mana exactly) = 77.8 damage; all-B gives 60, all-A 50.
    const a = allocateCasts([{ value: 100, mana: 100, wanted: 1, timed: true }, { value: 60, mana: 10, wanted: 1, timed: true }], 1, 0, 0, 50);
    expect(a.x[0]).toBeCloseTo(4 / 9, 9);
    expect(a.x[1]).toBeCloseTo(5 / 9, 9);
    expect(a.mana).toBeCloseTo(50, 9);
    expect(100 * a.x[0] + 60 * a.x[1]).toBeCloseTo(700 / 9, 9);
    // wanting MORE of the expensive spell never lowers the optimum
    const more = allocateCasts([{ value: 100, mana: 100, wanted: 3, timed: true }, { value: 60, mana: 10, wanted: 1, timed: true }], 1, 0, 0, 50);
    expect(100 * more.x[0] + 60 * more.x[1]).toBeGreaterThanOrEqual(700 / 9 - 1e-9);
  });
  it('lowering a cooldown never lowers output (regression: negative basic ability haste)', () => {
    // A mana-hungry mage with a wall that deals no damage: the old rotation scaled every cast down together.
    const b = testKit().base;
    const q: AbilityKit = { ...Q, cooldown: [1], cost: [40], costType: 'mana', parts: [{ kind: 'damage', damageType: 'magic', base: [80], ratios: [] }] };
    const wall: AbilityKit = { ...Q, slot: 'W', cooldown: [12], cost: [100], costType: 'mana', parts: [] };
    const e: AbilityKit = { ...Q, slot: 'E', cooldown: [8], cost: [70], costType: 'mana', parts: [{ kind: 'damage', damageType: 'magic', base: [150], ratios: [] }] };
    for (const autoUptime of [0.25, 0.85]) for (const mana of [300, 700, 3000]) {
      const kit = testKit({ usesMana: true, resource: 'Mana', autoUptime, base: { ...b, mana: [mana, 0] } }, { Q: q, W: wall, E: e });
      let last = -Infinity;
      for (const haste of [0, 10, 25, 50, 100, 200]) {
        const O = rotate(kit, 6, { basicAbilityHaste: haste }, S).O;
        expect(O, `uptime ${autoUptime}, mana ${mana}, haste ${haste}`).toBeGreaterThanOrEqual(last - 1e-9);
        last = O;
      }
      // and the wall is the first thing dropped when mana is short
      const r = rotate(kit, 6, {}, S);
      if (r.manaSpent < r.manaNeed - 1e-6) expect(r.abilities.W.casts).toBeLessThan(castsInFight(12, 10));
    }
  });
  it('ultimate availability = fight interval ÷ (fight interval + cooldown)', () => {
    // Fights arrive at random, on average every 90 s; the ultimate is used in the first fight in which it is ready:
    // one use per (cooldown + 90 s), a fight every 90 s.
    expect(availabilityOf(180, 90)).toBeCloseTo(1 / 3, 12);
    expect(availabilityOf(90, 90)).toBeCloseTo(0.5, 12);
    expect(availabilityOf(60, 90)).toBeCloseTo(0.6, 12);
    expect(availabilityOf(2, 90)).toBeCloseTo(0.978, 3);            // a short cooldown is practically always ready
    // with a chance that a fight calls for it (Lifeline): chance × I ÷ (I + chance × cooldown)
    expect(availabilityOf(90, 90, 0.5)).toBeCloseTo(1 / 3, 12);
    const kit = testKit({}, { R });
    const r = rotate(kit, 6, {}, S);
    expect(r.abilities.R.availability).toBeCloseTo(1 / 3, 9);
    expect(r.bySource.R).toBeCloseTo(casts(180) / 3 * 500 * 0.5, 9);
    expect(r.bySource.R).toBeCloseTo(83.333, 2);
    // haste is worth something at EVERY cooldown (regression: the old min(1, I ÷ cooldown) was flat below 90 s)
    const h = rotate(kit, 6, { ultimateHaste: 100 }, S);                // 90 s cooldown
    expect(h.abilities.R.availability).toBeCloseTo(0.5, 9);
    expect(h.bySource.R).toBeCloseTo(0.5 * casts(90) * 500 * 0.5, 9);
    const h2 = rotate(kit, 6, { ultimateHaste: 200 }, S);               // 60 s cooldown
    expect(h2.abilities.R.availability).toBeCloseTo(0.6, 9);
    expect(h2.O).toBeGreaterThan(h.O);
    let last = 0;
    for (const haste of [0, 20, 50, 100, 200, 400]) { const O = rotate(kit, 6, { ultimateHaste: haste }, S).O; expect(O).toBeGreaterThan(last); last = O; }
    // a toggle ultimate ignores haste entirely
    const toggle = testKit({}, { R: { ...R, isToggle: true, cooldown: [2], parts: [{ kind: 'damage', damageType: 'magic', base: [50], ratios: [], perSecond: true }] } });
    const t0 = rotate(toggle, 6, {}, S), t1 = rotate(toggle, 6, { ultimateHaste: 100, abilityHaste: 100 }, S);
    expect(t0.abilities.R.availability).toBe(1);
    expect(t0.bySource.R).toBeCloseTo(50 * 10 * 0.7 * 0.5, 9);     // a toggle is on for 70% of the fight: 175
    expect(t1.O).toBe(t0.O);
  });
  it('utility of the ultimate (utilityShare): output gated by availability, so ultimate haste is worth something', () => {
    // No parts at all, like Twisted Fate's Destiny: utilityShare 0.3 → 0.3 ÷ 0.7 of the rest of the output when it is ready.
    const destiny: AbilityKit = { ...R, parts: [], utilityShare: 0.3, utilityRationale: 'global presence' };
    const kit = testKit({}, { R: destiny });
    const plain = rotate(testKit(), 6, {}, S).O;                    // 250 from attacks
    const r = rotate(kit, 6, {}, S);
    expect(r.utility).toBeCloseTo((1 / 3) * (0.3 / 0.7) * 250, 9); // 180 s cooldown: ready in a third of the fights
    expect(r.O).toBeCloseTo(plain + r.utility, 9);
    expect(r.bySource.R).toBeCloseTo(r.utility, 9);
    // ultimate haste raises it through availability
    expect(rotate(kit, 6, { ultimateHaste: 100 }, S).utility).toBeCloseTo(0.5 * (0.3 / 0.7) * 250, 9);
    // when the ultimate is always available (a toggle) the utility is exactly utilityShare of the new total
    const always = rotate(testKit({}, { R: { ...destiny, isToggle: true } }), 6, {}, S);
    expect(always.utility / always.O).toBeCloseTo(0.3, 9);
    // the engine fixes the reference at the standard loadout: other stats then do not inflate the utility ...
    const fixed = rotate(kit, 6, { attackDamage: 100 }, S, { utilityRef: 250 });
    expect(fixed.utility).toBeCloseTo((1 / 3) * (0.3 / 0.7) * 250, 9);
    // ... and utilityRef 0 switches it off
    expect(rotate(kit, 6, {}, S, { utilityRef: 0 }).utility).toBe(0);
    // no ultimate before level 6
    expect(rotate(kit, 5, {}, S).utility).toBe(0);
  });
  it('area abilities hit targetsHit enemies, capped by maxTargets; "global" only hits everyone when flagged', () => {
    const aoe = (over: Partial<AbilityKit>) => rotate(testKit({}, { R: { ...R, cooldown: [90], ...over } }), 6, {}, S).abilities.R.targets;
    // the enemy aimed at counts in full, every further enemy at SECONDARY_TARGET_WEIGHT (0.5): splash damage is not
    // worth what damage on the chosen target is
    expect(aoe({ targeting: 'single' })).toBe(1);
    expect(aoe({ targeting: 'aoe' })).toBe(1.5);                           // 2 enemies → 1 + 0.5
    expect(aoe({ targeting: 'aoe', maxTargets: 1 })).toBe(1);
    expect(aoe({ targeting: 'global' })).toBe(1.5);
    expect(aoe({ targeting: 'global', maxTargets: 5 })).toBe(2.5);        // min(5, 2 × targetsHit) = 4 enemies → 1 + 0.5 × 3
  });
  it('mana limits casts for mana users only', () => {
    const base = testKit().base;
    const costly: AbilityKit = { ...Q, cost: [200], costType: 'mana' };
    const mana = testKit({ usesMana: true, resource: 'Mana', base: { ...base, mana: [600, 0] } }, { Q: costly });
    const r = rotate(mana, 6, {}, S);
    // the rotation wants 2.54 casts × 200 = 508 mana. The fight starts with 20 / 40 / 60 / 80% of the 600 pool
    // (no regeneration): 120, 240, 360, 480 mana → 0.6, 1.2, 1.8, 2.4 casts; on average 1.5.
    expect(r.manaNeed).toBeCloseTo(C5 * 200, 9);
    expect(r.manaSupply).toBeCloseTo(300, 9);                      // the average state
    expect(r.abilities.Q.casts).toBeCloseTo(1.5, 9);
    expect(r.manaSpent).toBeCloseTo(300, 9);
    expect(r.manaFactor).toBeCloseTo(300 / (C5 * 200), 9);
    // more mana → more casts; a champion without mana is never limited
    expect(rotate(mana, 6, { mana: 600 }, S).O).toBeGreaterThan(r.O);
    const free = rotate(testKit({}, { Q: costly }), 6, {}, S);
    expect(free.manaFactor).toBe(1);
    expect(rotate(testKit({}, { Q: costly }), 6, { mana: 600 }, S).O).toBe(free.O);
    // mana regenerates between fights, at most to a full pool: 2 per second × 90 s = 180 → 300, 420, 540, 600 (+20 in the fight)
    const regen = testKit({ usesMana: true, resource: 'Mana', base: { ...base, mana: [600, 0], manaRegen: [10, 0] } }, { Q: costly });
    expect(rotate(regen, 6, {}, S).manaSpent).toBeCloseTo((320 + 440 + C5 * 200 + C5 * 200) / 4, 9);
    // when mana is short the least efficient spell goes first: a second spell that deals a tenth of the damage per mana
    const weak: AbilityKit = { ...costly, slot: 'W', parts: [{ kind: 'damage', damageType: 'magic', base: [10], ratios: [] }] };
    const two = rotate(testKit({ usesMana: true, resource: 'Mana', base: { ...base, mana: [600, 0] } }, { Q: costly, W: weak }), 6, {}, S);
    expect(two.abilities.Q.casts).toBeCloseTo(1.5, 9);
    expect(two.abilities.W.casts).toBe(0);
    // a doubled mana cost (Actualizer) halves what the pool buys
    expect(rotate(mana, 6, {}, S, { manaCostMult: 2 }).abilities.Q.casts).toBeCloseTo(0.75, 9);
  });
  it('a toggle with a per-second cost pays for the time it is on', () => {
    const base = testKit().base;
    const storm: AbilityKit = { ...R, isToggle: true, cooldown: [2], cost: [60], costPerSecond: [40], costType: 'mana',
      parts: [{ kind: 'damage', damageType: 'magic', base: [50], ratios: [], perSecond: true }] };
    const r = rotate(testKit({ usesMana: true, resource: 'Mana', base: { ...base, mana: [4000, 0] } }, { R: storm }), 6, {}, S);
    expect(r.manaNeed).toBeCloseTo(60 + 40 * 7, 9);                 // activation + 7 s switched on
    expect(r.manaSpent).toBeCloseTo(340, 9);                        // 4000 mana: never short
  });
  it('heals and shields for allies count as offense, for self as defense', () => {
    const heal: AbilityKit = { ...Q, parts: [{ kind: 'heal', base: [100], ratios: [], recipient: 'ally' }] };
    const r = rotate(testKit({}, { Q: heal }), 6, { healShieldPowerPercent: 20 }, S);
    expect(r.allyHealShield).toBeCloseTo(100 * C5 * 1.2, 9);
    expect(r.O).toBeCloseTo(250 + 100 * C5 * 1.2, 9);
    const self: AbilityKit = { ...Q, parts: [{ kind: 'shield', base: [100], ratios: [], recipient: 'self' }] };
    const s = rotate(testKit({}, { Q: self }), 6, {}, S);
    expect(s.O).toBeCloseTo(250, 9);
    expect(s.E).toBeCloseTo((1000 + 100 * C5) * 2, 9);
  });
});

describe('defense', () => {
  it('effective health against the incoming mix', () => {
    // 1000 health, 100 armor and MR, 50/50 physical/magic: intake 0.5 → E = 2000
    expect(rotate(testKit(), 6, {}, S).E).toBeCloseTo(2000, 9);
    // +100 armor: physical intake 1/3 → 0.5×(1/3) + 0.5×0.5 = 0.41667 → E = 2400
    expect(rotate(testKit(), 6, { armor: 100 }, S).E).toBeCloseTo(2400, 9);
    // +500 health → 3000
    expect(rotate(testKit(), 6, { health: 500 }, S).E).toBeCloseTo(3000, 9);
  });
  it('vamp and regeneration heal during the fight', () => {
    // 10% life steal on 250 attack damage = 25 health → +50 effective health
    expect(rotate(testKit(), 6, { lifeStealPercent: 10 }, S).E).toBeCloseTo(2050, 9);
    expect(rotate(testKit(), 6, { omnivampPercent: 10 }, S).E).toBeCloseTo(2050, 9);
    expect(rotate(testKit(), 6, { physicalVampPercent: 10 }, S).E).toBeCloseTo(2050, 9);
    // 2 health per second for 10 s = 20 health → +40
    expect(rotate(testKit(), 6, { healthRegenFlatPerSecond: 2 }, S).E).toBeCloseTo(2040, 9);
  });
});
