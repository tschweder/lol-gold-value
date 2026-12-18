// Damage calculator (docs/SPEC-damage.md §2): hand-computed cases, mitigation edge cases, the all-champions base
// sweep, the kit fields for the calculator, combos and speed. Numbers in comments are worked out by hand from the game
// data the calculator reads (kit values, item stat blocks, the level growth curve 0.7025 + 0.0175 × (L − 1)).

import { describe, expect, it } from 'vitest';
import { buildDamageReport, derive, effectiveResistance, mitigationMultiplier, resistanceMultiplier, rotate, variantWeights } from '../src/index.ts';
import type { AbilityKit, ChampionKit, DamageReport, EffectPart } from '../src/index.ts';
import { TEST_SCENARIO as T, engineFor, hasRealKits, testKit } from './helpers.ts';

const growth = (level: number) => (level - 1) * (0.7025 + 0.0175 * (level - 1));

describe('mitigation (wiki "Armor penetration": flat reduction, % reduction, % penetration, flat penetration)', () => {
  it('order of operations: the wiki\'s worked example', () => {
    // 300 armor, 30 flat reduction → 270, 30% reduction → 189, 45% penetration → 103.95, 10 flat penetration → 93.95
    expect(effectiveResistance(300, 30, 30, 45, 10)).toBeCloseTo(93.95, 9);
    expect(mitigationMultiplier(300, 30, 30, 45, 10)).toBeCloseTo(100 / 193.95, 12);
    // 18 armor with 30 flat reduction → −12, and nothing after it applies to a negative value
    expect(effectiveResistance(18, 30, 30, 45, 10)).toBeCloseTo(-12, 9);
  });
  it('edge cases: zero, negative and over-penetrated resistances', () => {
    expect(resistanceMultiplier(0)).toBe(1);
    expect(resistanceMultiplier(100)).toBeCloseTo(0.5, 12);
    expect(resistanceMultiplier(-100)).toBeCloseTo(1.5, 12);           // 2 − 100 ÷ 200
    expect(effectiveResistance(10, 0, 0, 0, 30)).toBe(0);                // penetration stops at 0: × 1, never more
    expect(effectiveResistance(0, 50, 0, 50, 30)).toBe(0);               // percent effects do nothing at 0
    expect(effectiveResistance(-20, 50, 0, 50, 30)).toBe(-20);           // nor below 0
    expect(effectiveResistance(50, 0, 60, 0, 0)).toBe(-10);              // flat reduction goes below 0
  });
});

describe('the calculator on hand-made kits (kit fields for the calculator)', () => {
  const S = { ...T, target: { ...T.target, armor: 0, magicResist: 0, avgHealthPercent: 100 } };
  const report = (kit: ChampionKit, ranks = { Q: 1, W: 0, E: 0, R: 0 }, crit: 'none' | 'expected' | 'always' = 'expected'): DamageReport =>
    buildDamageReport({ kit, level: 6, ranks, d: derive(kit, 6, {}), rawCritChancePercent: 0, S, crit, items: [], warnings: [],
      target: { maxHealth: 2000, armor: 0, magicResist: 0 } });
  const Q = (parts: (EffectPart & Record<string, unknown>)[]): AbilityKit => ({ slot: 'Q', name: 'Volley', maxRank: 5, cooldown: [8], cost: [50], costType: 'mana', isToggle: false, targeting: 'single', parts });

  it('labels, per-hit amounts × hits, alternatives and modelling averages', () => {
    const kit = testKit({}, { Q: Q([
      { kind: 'damage', damageType: 'physical', base: [20], ratios: [{ stat: 'ad', coeff: 0.1 }], label: 'Per arrow', hits: 3 },
      { kind: 'damage', damageType: 'magic', base: [100], ratios: [], label: 'Edge', variantOf: 'zone', variantWeight: 0.75 },
      { kind: 'damage', damageType: 'magic', base: [200], ratios: [], label: 'Centre', variantOf: 'zone', variantWeight: 0.25, blend: 'assumes the centre on a quarter of casts' },
      { kind: 'damage', damageType: 'magic', base: [50], ratios: [], hitShare: 0.5 },
    ]) });
    const q = report(kit).abilities.find((a) => a.slot === 'Q')!;
    // (20 + 10% of 100 AD) × 3 hits = 90; 0 armor
    expect(q.lines[0]).toMatchObject({ label: 'Per arrow', hits: 3, raw: 90, afterMitigation: 90 });
    expect(q.lines[0].formula).toMatch(/× 3 hits/);
    expect(q.lines[1]).toMatchObject({ label: 'Edge', variantOf: 'zone', raw: 100 });
    expect(q.lines[2]).toMatchObject({ label: 'Centre', variantOf: 'zone', blend: 'assumes the centre on a quarter of casts', raw: 200 });
    // the full hit, with the fight model's share stated separately
    expect(q.lines[3]).toMatchObject({ raw: 50, afterMitigation: 50, modelledHitShare: 0.5 });
    // one cast: 90 + the edge (the variant with the larger weight) + 50 = 240; a blend makes the ability approximate
    expect(q.totalAfterMitigation).toBeCloseTo(240, 9);
    expect(q.quality).toBe('approximate');
    // the fight model weighs the alternatives and multiplies the hits: 90 + 0.75 × 100 + 0.25 × 200 + 25 = 240 per cast
    expect(variantWeights(kit.abilities.Q.parts)).toEqual([1, 0.75, 0.25, 1]);
    const blend = testKit({}, { Q: Q([{ kind: 'damage', damageType: 'physical', base: [90 + 0.75 * 100 + 0.25 * 200 + 25], ratios: [] }]) });
    expect(rotate(kit, 6, {}, S).bySource.Q).toBeCloseTo(rotate(blend, 6, {}, S).bySource.Q, 6);
  });
  it('without weights the alternatives share equally; without the new fields nothing changes', () => {
    const kit = testKit({}, { Q: Q([
      { kind: 'damage', damageType: 'true', base: [100], ratios: [], variantOf: 'v' },
      { kind: 'damage', damageType: 'true', base: [300], ratios: [], variantOf: 'v' },
    ]) });
    expect(variantWeights(kit.abilities.Q.parts)).toEqual([0.5, 0.5]);
    expect(report(kit).abilities.find((a) => a.slot === 'Q')!.totalAfterMitigation).toBe(100);   // the first variant on ties
    const plain = testKit({}, { Q: Q([{ kind: 'damage', damageType: 'true', base: [100], ratios: [] }]) });
    const q = report(plain).abilities.find((a) => a.slot === 'Q')!;
    expect(q.lines[0]).toMatchObject({ label: 'Damage', hits: 1, raw: 100 });
    expect(q.quality).toBe('exact');
    expect(q.lines[0].variantOf).toBeUndefined();
  });
  it('crit modes on an ability that can crit and on the basic attack', () => {
    const kit = testKit({}, { Q: Q([{ kind: 'damage', damageType: 'physical', base: [100], ratios: [], canCrit: true }]) });
    const d = derive(kit, 6, { critChancePercent: 50 });
    const r = (crit: 'none' | 'expected' | 'always') => buildDamageReport({ kit, level: 6, ranks: { Q: 1, W: 0, E: 0, R: 0 }, d, rawCritChancePercent: 50, S, crit, items: [], warnings: [], target: { maxHealth: 2000, armor: 0, magicResist: 0 } });
    expect(r('none').abilities[0].lines[0].raw).toBe(100);
    expect(r('always').abilities[0].lines[0].raw).toBeCloseTo(200, 9);
    expect(r('expected').abilities[0].lines[0].raw).toBeCloseTo(150, 9);   // 1 + 0.5 × (2 − 1)
    expect(r('expected').autoAttack.raw).toBeCloseTo(150, 9);               // Testa: 100 AD
  });
});

describe.runIf(hasRealKits())('the calculator on the generated kits', async () => {
  // rune-less intent: hand-computed numbers from the kit and item data (rune procs and keystones: runes.test.ts)
  const { data, engine } = await engineFor('real', undefined, { runes: 'none' });
  const item = (n: string) => { const it = data.items.find((i) => i.name === n); if (!it) throw new Error(n); return it.id; };
  const kitOf = (id: string) => (data.kits as ChampionKit[]).find((k) => k.id === id)!;
  const ability = (r: DamageReport, slot: string) => r.abilities.find((a) => a.slot === slot)!;

  it('Karthus: Requiem at rank 3, alone and through Void Staff', () => {
    // level 16, no items: 500 + 70% of 0 AP = 500 magic; 50 MR → × 100/150 = 333.33
    const bare = engine.damageCalc({ championId: 'Karthus', level: 16, target: { maxHealth: 3000, armor: 50, magicResist: 50 } });
    expect(bare.ranks.R).toBe(3);
    const R = ability(bare, 'R');
    expect(R.lines[0].raw).toBeCloseTo(500, 9);
    expect(R.totalAfterMitigation).toBeCloseTo(1000 / 3, 6);
    expect(R.percentOfCurrentHealth).toBeCloseTo(1000 / 3 / 3000 * 100, 6);
    // Void Staff: 95 AP, 40% magic penetration: 500 + 66.5 = 566.5 against 50 × 0.6 = 30 MR → 566.5 ÷ 1.3 = 435.77
    const vs = engine.damageCalc({ championId: 'Karthus', level: 16, itemIds: [item('Void Staff')], target: { maxHealth: 3000, armor: 50, magicResist: 50 } });
    expect(ability(vs, 'R').lines[0].raw).toBeCloseTo(566.5, 9);
    expect(vs.mitigation.effectiveMagicResist).toBeCloseTo(30, 9);
    expect(ability(vs, 'R').totalAfterMitigation).toBeCloseTo(566.5 / 1.3, 6);
    expect(ability(vs, 'R').lines[0].formula).toMatch(/500 \+ 70% AP \(66\.5\) = 567/);
  });
  it('Karthus: Lay Waste, every line is its base + 52.5%-type AP ratio through magic resist (a modelled blend is flagged)', () => {
    const r = engine.damageCalc({ championId: 'Karthus', level: 11, itemIds: [item("Rabadon's Deathcap")], target: { maxHealth: 2000, armor: 0, magicResist: 40 } });
    // Rabadon's: 130 AP × 1.3 = 169
    expect(r.stats.abilityPower).toBeCloseTo(169, 9);
    const q = ability(r, 'Q');
    expect(q.rank).toBe(5);
    const parts = kitOf('Karthus').abilities.Q.parts;
    q.lines.forEach((l, i) => {
      const p = parts[i];
      const coeff = p.ratios.reduce((s, x) => s + (typeof x.coeff === 'number' ? x.coeff : x.coeff[4]) * (x.stat === 'ap' ? 169 : 0), 0);
      expect(l.raw).toBeCloseTo(p.base[4] + coeff, 9);
      expect(l.afterMitigation).toBeCloseTo((p.base[4] + coeff) * 100 / 140, 9);
    });
    if (parts.some((p) => (p as { blend?: string }).blend) || (kitOf('Karthus').abilities.Q.notes ?? []).some((n) => /blend/.test(n))) expect(q.quality).toBe('approximate');
  });
  it('Annie: Disintegrate through Rabadon\'s Deathcap and Sorcerer\'s Shoes', () => {
    // level 11, Q rank 5: 260 + 80% × 169 AP = 395.2; 60 MR − 12 flat penetration = 48 → × 100/148 = 267.03
    const r = engine.damageCalc({ championId: 'Annie', level: 11, ranks: { Q: 5 }, itemIds: [item("Rabadon's Deathcap"), item("Sorcerer's Shoes")], target: { maxHealth: 2000, armor: 60, magicResist: 60 } });
    expect(ability(r, 'Q').lines[0].raw).toBeCloseTo(395.2, 9);
    expect(r.mitigation.effectiveMagicResist).toBe(48);
    expect(ability(r, 'Q').totalAfterMitigation).toBeCloseTo(395.2 / 1.48, 6);
    // Tibbers' aura: a per-second line, its total over 10 s, the fight model's 60% share shown but not applied
    const tib = ability(engine.damageCalc({ championId: 'Annie', level: 16, target: { maxHealth: 2000, armor: 0, magicResist: 0 } }), 'R').lines.find((l) => l.perSecond)!;
    expect(tib).toMatchObject({ raw: 20, duration: 10, totalOverDuration: 200, modelledHitShare: 0.6 });
  });
  it('Zed: Shadow Slash through Youmuu\'s Ghostblade (Lethality) and Serylda\'s Grudge (armor penetration)', () => {
    // level 11: base AD 63 + 3.4 × 8.775 = 92.835, bonus AD 55 + 45 = 100. E rank 5: 160 + 70% × 100 = 230.
    // 100 armor × (1 − 35%) − 18 Lethality = 47 → × 100/147 = 156.46
    const r = engine.damageCalc({ championId: 'Zed', level: 11, ranks: { E: 5 }, itemIds: [item("Youmuu's Ghostblade"), item("Serylda's Grudge")], target: { maxHealth: 2000, armor: 100, magicResist: 50 } });
    expect(r.stats.attackDamage).toBeCloseTo(63 + 3.4 * growth(11) + 100, 9);
    expect(r.stats.armorPenFlat).toBe(18);
    expect(r.mitigation.effectiveArmor).toBeCloseTo(47, 9);
    expect(ability(r, 'E').lines[0].raw).toBeCloseTo(230, 9);
    expect(ability(r, 'E').totalAfterMitigation).toBeCloseTo(230 / 1.47, 6);
    // Lethality at level 1 is the same 18 (it no longer scales with level: wiki, since V14.1)
    expect(engine.damageCalc({ championId: 'Zed', level: 1, itemIds: [item("Youmuu's Ghostblade")], target: { maxHealth: 2000, armor: 100, magicResist: 50 } }).mitigation.effectiveArmor).toBe(82);
    // penetration beyond the armor: 18 Lethality against 10 armor → 0, damage × 1
    expect(engine.damageCalc({ championId: 'Zed', level: 11, itemIds: [item("Youmuu's Ghostblade")], target: { maxHealth: 2000, armor: 10, magicResist: 0 } }).mitigation.physical).toBe(1);
  });
  it('Jinx: basic attacks with crit, in the three crit modes', () => {
    // level 18: AD 59 + 3 × 17 = 110; + Infinity Edge 75 + B. F. Sword 40 = 225. Crit 25 + 15 = 40%, crit damage 200% + 30% = 230%
    const ids = [item('Infinity Edge'), item('B. F. Sword'), item('Cloak of Agility')];
    const r = (crit: 'none' | 'expected' | 'always') => engine.damageCalc({ championId: 'Jinx', level: 18, itemIds: ids, crit, target: { maxHealth: 3000, armor: 100, magicResist: 50 } });
    expect(r('none').stats.attackDamage).toBeCloseTo(225, 9);
    expect(r('none').autoAttack).toMatchObject({ raw: 225, afterMitigation: 112.5, critChance: 0.4 });
    expect(r('always').autoAttack.raw).toBeCloseTo(517.5, 9);                  // 225 × 2.3
    expect(r('always').autoAttack.afterMitigation).toBeCloseTo(258.75, 9);
    expect(r('expected').autoAttack.raw).toBeCloseTo(225 * 1.52, 9);          // 1 + 0.4 × 1.3
    expect(r('expected').autoAttack.afterMitigation).toBeCloseTo(171, 9);
    // the sheet shows the raw and the effective crit chance
    expect(r('expected').stats.critChancePercentRaw).toBe(40);
    expect(r('expected').stats.critChancePercentEffective).toBeCloseTo(40, 9);
  });
  it('crit chance over 100% is capped for the calculator, and the sheet shows both numbers', () => {
    const ids = ['Infinity Edge', 'Phantom Dancer', "Lord Dominik's Regards", 'The Collector', 'Navori Flickerblade'].map(item);
    const r = engine.damageCalc({ championId: 'Jinx', level: 18, itemIds: ids, crit: 'expected', target: { maxHealth: 3000, armor: 0, magicResist: 0 } });
    expect(r.stats.critChancePercentRaw).toBe(125);
    expect(r.stats.critChancePercentEffective).toBe(100);
    expect(r.autoAttack.critChance).toBe(1);
    expect(r.autoAttack.raw).toBeCloseTo(r.stats.attackDamage * 2.3, 9);     // every attack crits, no more
    expect(r.warnings.some((w) => /125% critical strike chance/.test(w))).toBe(true);
  });
  it('Garen: Demacian Justice against the dummy\'s missing health', () => {
    // level 16, rank 3: 275 true + 35% of missing health. Full health: 275. At 40% of 2000: 275 + 0.35 × 1200 = 695.
    const at = (pct: number, dr = 0) => ability(engine.damageCalc({ championId: 'Garen', level: 16, target: { maxHealth: 2000, armor: 100, magicResist: 100, currentHealthPercent: pct, damageReductionPercent: dr } }), 'R');
    expect(at(100).totalAfterMitigation).toBeCloseTo(275, 9);
    expect(at(40).totalAfterMitigation).toBeCloseTo(695, 9);
    expect(at(40).percentOfCurrentHealth).toBeCloseTo(695 / 800 * 100, 9);
    // damage reduction comes last, true damage included: 695 × 0.9
    expect(at(40, 10).totalAfterMitigation).toBeCloseTo(625.5, 9);
    expect(at(40).lines[0].formula).toMatch(/275 \+ 35% target's missing health \(420\) = 695/);
  });
  it('Darius: Decimate at rank 5 (level 11) is base + ratio on total AD through armor', () => {
    const k = kitOf('Darius');
    const AD = k.base.attackDamage[0] + k.base.attackDamage[1] * growth(11) + 45;   // + Black Cleaver's 45 AD
    const p = k.abilities.Q.parts[0];
    const coeff = typeof p.ratios[0].coeff === 'number' ? p.ratios[0].coeff : p.ratios[0].coeff[4];
    const r = engine.damageCalc({ championId: 'Darius', level: 11, ranks: { Q: 5 }, itemIds: [item('Black Cleaver')], target: { maxHealth: 2500, armor: 120, magicResist: 50 }, tunables: { [item('Black Cleaver')]: { carveShred: 0 } } });
    expect(ability(r, 'Q').lines[0].raw).toBeCloseTo(p.base[4] + coeff * AD, 9);
    expect(ability(r, 'Q').totalAfterMitigation).toBeCloseTo((p.base[4] + coeff * AD) / 2.2, 9);
    // with Carve at its default (30%, full stacks): 120 × 0.7 = 84 armor
    const full = engine.damageCalc({ championId: 'Darius', level: 11, ranks: { Q: 5 }, itemIds: [item('Black Cleaver')], target: { maxHealth: 2500, armor: 120, magicResist: 50 } });
    expect(full.mitigation.effectiveArmor).toBeCloseTo(84, 9);
    expect(full.warnings.some((w) => /Black Cleaver.*full stacks/.test(w))).toBe(true);
    // Noxian Guillotine is true damage
    expect(ability(full, 'R').lines[0].damageType).toBe('true');
    expect(ability(full, 'R').lines[0].afterMitigation).toBeCloseTo(ability(full, 'R').lines[0].raw, 9);
  });
  it('alternatives picked by the target\'s health: Evelynn R steps at 30%', () => {
    // level 16, rank 3, 0 AP, 0 MR: 375 above 30% of maximum health, 900 below it
    const at = (pct: number) => ability(engine.damageCalc({ championId: 'Evelynn', level: 16, target: { maxHealth: 2000, armor: 0, magicResist: 0, currentHealthPercent: pct } }), 'R');
    expect(at(31).totalAfterMitigation).toBeCloseTo(375, 9);
    expect(at(29).totalAfterMitigation).toBeCloseTo(900, 3);            // (the kit stores 900.00004)
    expect(at(31).lines.map((l) => l.counted)).toEqual([true, false]);
    expect(at(29).lines.map((l) => l.counted)).toEqual([false, true]);
    expect(at(30).totalAfterMitigation).toBeCloseTo(375, 9);            // "below 30%": not at exactly 30
    // in the combo the step uses the dummy's health at that moment
    const c = engine.damageCalc({ championId: 'Evelynn', level: 16, target: { maxHealth: 1000, armor: 0, magicResist: 0, currentHealthPercent: 35 }, combo: ['A', 'A', 'R'] });
    expect(c.combo.steps[2].damage).toBeCloseTo(c.combo.steps[1].remainingHealth < 300 ? 900 : 375, 3);
  });
  it('a linear missing-health scaling: Veigar R between its minimum at full health and its maximum at 33.3%', () => {
    // rank 3, 0 AP, 0 MR: minimum 325, maximum 650 (+1.5% per 1% missing health, capped at 66.67% missing)
    const at = (pct: number) => ability(engine.damageCalc({ championId: 'Veigar', level: 16, target: { maxHealth: 2000, armor: 0, magicResist: 0, currentHealthPercent: pct } }), 'R');
    expect(at(100).totalAfterMitigation).toBeCloseTo(325, 9);
    expect(at(66).totalAfterMitigation).toBeCloseTo(325 + 325 * 34 / 66.67, 9);     // 490.7
    expect(at(33).totalAfterMitigation).toBeCloseTo(650, 9);                         // past the cap
    expect(at(10).totalAfterMitigation).toBeCloseTo(650, 9);
    expect(at(66).lines[0]).toMatchObject({ counted: true });
    expect(at(66).lines[1]).toMatchObject({ counted: false, raw: 650 });            // the maximum stays shown as the end point
    expect(at(66).lines[0].formula).toMatch(/\+51% because the target is at 66% health/);
  });
  it('alternatives picked by stacks when the request says how many (Darius R); else the heavier one', () => {
    // rank 3, 0 bonus AD, true damage: 375 with no stacks, 750 at 5; 3 stacks → 375 + 3/5 × 375 = 600
    const at = (stacks?: number) => ability(engine.damageCalc({ championId: 'Darius', level: 16, target: { maxHealth: 3000, armor: 0, magicResist: 0 }, ...(stacks !== undefined ? { stacks: { R: stacks } } : {}) }), 'R');
    expect(at(0).totalAfterMitigation).toBeCloseTo(375, 9);
    expect(at(3).totalAfterMitigation).toBeCloseTo(600, 9);
    expect(at(5).totalAfterMitigation).toBeCloseTo(750, 9);
    expect(at(9).totalAfterMitigation).toBeCloseTo(750, 9);
    expect(at().totalAfterMitigation).toBeCloseTo(750, 9);              // weight 0.8 on the five-stack alternative
    expect(at().lines.find((l) => l.counted)!.label).toMatch(/5 stacks/);
  });
  it('Vi E: the empowered attack\'s 100% AD is added back, as in the tooltip', () => {
    // level 11, rank 3 (E maxed second): 60 + 10% AD + 100% AP, stored net of the attack; Vi's AD 61 + 3.9 × 8.775 = 95.2
    const r = engine.damageCalc({ championId: 'Vi', level: 11, ranks: { E: 3 }, target: { maxHealth: 2000, armor: 0, magicResist: 0 } });
    const AD = 61 + 3.9 * growth(11);
    expect(ability(r, 'E').lines[0].raw).toBeCloseTo(60 + 0.1 * AD + AD, 9);
    expect(ability(r, 'E').lines[0].notes).toContain('includes the basic attack it empowers (100% AD), as the tooltip does');
  });
  it('Garen E: per spin × spins, the assumed spin count flagged', () => {
    // level 16, rank 5: (20 + 65% AD) per spin × 7 spins; Garen's AD 69 + 4.5 × 14.4375 = 133.97
    const r = engine.damageCalc({ championId: 'Garen', level: 16, target: { maxHealth: 2000, armor: 0, magicResist: 0 } });
    const e = ability(r, 'E');
    const AD = 69 + 4.5 * growth(16);
    const spin = e.lines[0];
    expect(spin.hits).toBe(7);
    expect(spin.raw).toBeCloseTo((20 + 0.65 * AD) * 7, 9);
    expect(spin.formula).toMatch(/× 7 hits/);
    expect(spin.blend).toMatch(/7 spins/);
    expect(e.quality).toBe('approximate');
    // per-rank hits are read at the rank: rank 1 is the first entry of the kit's array (or the single number)
    const k = kitOf('Garen').abilities.E.parts[0];
    const h1 = k.hits === undefined ? 1 : typeof k.hits === 'number' ? k.hits : k.hits[0];
    expect(ability(engine.damageCalc({ championId: 'Garen', level: 16, ranks: { E: 1 }, target: { maxHealth: 2000, armor: 0, magicResist: 0 } }), 'E').lines[0].hits).toBe(h1);
  });
  it('toggles are per-second lines with no duration: reported per second, not in the total or the combo', () => {
    const r = engine.damageCalc({ championId: 'Karthus', level: 11, ranks: { E: 3 }, target: { maxHealth: 2000, armor: 0, magicResist: 0 }, combo: ['E', 'A'] });
    const e = ability(r, 'E');
    const line = e.lines[0];
    expect(line.perSecond).toBe(true);
    expect(line.duration).toBeUndefined();
    expect(line.totalOverDuration).toBeUndefined();
    expect(line.formula).not.toMatch(/1 s/);
    expect(e.totalAfterMitigation).toBe(0);
    expect(e.toggle!.damagePerSecond).toBeCloseTo(line.afterMitigation, 9);
    expect(r.combo.steps[0].damage).toBe(0);
    expect(r.combo.steps[0].what).toMatch(/per second while it stays on/);
    // left out of the default combo; every toggle in the kits gets the same treatment
    expect(engine.damageCalc({ championId: 'Karthus', level: 11, target: { maxHealth: 2000, armor: 0, magicResist: 0 } }).combo.sequence).not.toContain('E');
    for (const k of data.kits as ChampionKit[]) for (const slot of ['Q', 'W', 'E', 'R'] as const) {
      if (!k.abilities[slot].isToggle) continue;
      const ab = ability(engine.damageCalc({ championId: k.id, level: 18, target: { maxHealth: 2000, armor: 0, magicResist: 0 } }), slot);
      expect(ab.toggle, `${k.id} ${slot}`).toBeDefined();
      for (const l of ab.lines) if (l.perSecond) expect(l.duration, `${k.id} ${slot}`).toBeUndefined();
    }
    // a non-toggle ability has no toggle field
    expect(ability(r, 'R').toggle).toBeUndefined();
  });
  it('a damage-over-time ability: Noxious Blast\'s total over its duration', () => {
    // Cassiopeia Q rank 5: 205 + 75% AP over 3 s; 0 AP, 0 MR → 205
    const q = ability(engine.damageCalc({ championId: 'Cassiopeia', level: 9, ranks: { Q: 5 }, target: { maxHealth: 2000, armor: 0, magicResist: 0 } }), 'Q');
    expect(q.lines[0]).toMatchObject({ raw: 205, afterMitigation: 205, duration: 3 });
    expect(q.totalAfterMitigation).toBe(205);
  });
  it('flat magic-resist reduction can take the dummy below 0 (Malignance in its zone)', () => {
    // Annie Q rank 5 with Malignance (90 AP): 260 + 72 = 332; 4 MR − 10 = −6 → × (2 − 100/106)
    const mal = item('Malignance');
    const r = engine.damageCalc({ championId: 'Annie', level: 11, ranks: { Q: 5 }, itemIds: [mal], tunables: { [mal]: { shredUptime: 1 } }, target: { maxHealth: 2000, armor: 0, magicResist: 4 } });
    expect(r.mitigation.effectiveMagicResist).toBeCloseTo(-6, 9);
    expect(ability(r, 'Q').totalAfterMitigation).toBeCloseTo(332 * (2 - 100 / 106), 6);
  });
  it('item procs: one application against the dummy, amplifiers where they apply', () => {
    // Kraken Slayer: the proc grows with the target's missing health
    const kr = item('Kraken Slayer');
    const at = (pct: number) => engine.damageCalc({ championId: 'Jinx', level: 18, itemIds: [kr], crit: 'none', target: { maxHealth: 2000, armor: 0, magicResist: 0, currentHealthPercent: pct } }).itemProcs.find((p) => p.itemId === kr)!.lines[0];
    expect(at(50).raw).toBeGreaterThan(at(100).raw);
    expect(at(100).notes).toContain('every 3rd basic attack');
    // Blade of the Ruined King: 6% of current health (ranged) on every attack, in the auto-attack card
    const botrk = item('Blade of The Ruined King');
    const b = engine.damageCalc({ championId: 'Jinx', level: 18, itemIds: [botrk], target: { maxHealth: 2000, armor: 0, magicResist: 0, currentHealthPercent: 50 } });
    expect(b.autoAttack.onHit.some((l) => Math.abs(l.raw - 0.06 * 1000) < 1e-9)).toBe(true);
    // Liandry's Torment burns for 6% of maximum health, and its amplifier applies to every damage line
    const li = item("Liandry's Torment");
    const l = engine.damageCalc({ championId: 'Karthus', level: 16, itemIds: [li], tunables: { [li]: { sufferingAverage: 6 } }, target: { maxHealth: 3000, armor: 0, magicResist: 0 } });
    expect(l.itemProcs[0].lines[0].raw).toBeCloseTo(180, 9);
    expect(l.itemProcs[0].lines[0].afterMitigation).toBeCloseTo(180 * 1.06, 9);
    // Shadowflame's crit on magic damage only below 40% health
    const sf = item('Shadowflame');
    const above = engine.damageCalc({ championId: 'Annie', level: 11, ranks: { Q: 5 }, itemIds: [sf], target: { maxHealth: 2000, armor: 0, magicResist: 0, currentHealthPercent: 60 } });
    const below = engine.damageCalc({ championId: 'Annie', level: 11, ranks: { Q: 5 }, itemIds: [sf], target: { maxHealth: 2000, armor: 0, magicResist: 0, currentHealthPercent: 30 } });
    expect(ability(below, 'Q').totalAfterMitigation).toBeCloseTo(ability(above, 'Q').totalAfterMitigation * 1.2, 6);
  });
  it('combo: default sequence, health tracking, kill and overkill, custom tokens', () => {
    const r = engine.damageCalc({ championId: 'Garen', level: 16, target: { maxHealth: 1500, armor: 50, magicResist: 50 } });
    // every damaging ability once in the skill order, R last, an attack after each
    expect(r.combo.sequence.at(-2)).toBe('R');
    expect(r.combo.sequence.filter((t) => t === 'A').length).toBe(r.combo.sequence.length / 2);
    let hp = 1500;
    for (const s of r.combo.steps) { if (s.afterKill) continue; hp = Math.max(0, hp - s.damage); expect(s.remainingHealth).toBeCloseTo(hp, 6); }
    // R in the combo is worth more than R on a full-health dummy: the missing health is the damage already dealt
    const rStep = r.combo.steps.find((s) => /Demacian Justice/.test(s.what))!;
    expect(rStep.damage).toBeGreaterThan(ability(r, 'R').totalAfterMitigation);
    // a small dummy dies; the damage after the kill is reported as overkill, not counted
    const small = engine.damageCalc({ championId: 'Garen', level: 16, target: { maxHealth: 500, armor: 0, magicResist: 0 }, combo: ['E', 'A', 'A', 'Q', 'R'] });
    expect(small.combo.kills).toBe(true);
    expect(small.combo.total).toBeGreaterThanOrEqual(500);
    const counted = small.combo.steps.filter((s) => !s.afterKill).reduce((t, s) => t + s.damage, 0);
    expect(small.combo.total).toBeCloseTo(counted, 9);
    const all = small.combo.steps.reduce((t, s) => t + s.damage, 0);
    expect(small.combo.overkill).toBeCloseTo(all - 500, 6);
    expect(small.combo.steps.some((s) => s.afterKill)).toBe(true);
    // unknown tokens are dropped with a warning
    const odd = engine.damageCalc({ championId: 'Garen', level: 16, target: { maxHealth: 500, armor: 0, magicResist: 0 }, combo: ['Q', 'X', 'a'] });
    expect(odd.combo.sequence).toEqual(['Q', 'A']);
    expect(odd.warnings.some((w) => /combo/.test(w))).toBe(true);
  });
  it('combo: a spellblade procs on the first attack after an ability, and again once its cooldown has passed on the combo clock', () => {
    const tf = item('Trinity Force');
    const r = engine.damageCalc({ championId: 'Garen', level: 11, itemIds: [tf], target: { maxHealth: 5000, armor: 0, magicResist: 0 }, combo: ['A', 'Q', 'A', 'E', 'A'] });
    const withTf = r.combo.steps.map((s) => /Trinity Force/.test(s.what));
    // rune round 3: procs with a cooldown re-arm on the combo's clock (Spellblade 1.5 s): the attack after E procs again
    expect(withTf).toEqual([false, false, true, false, true]);
    const tfProc = r.itemProcs.find((p) => p.name === 'Trinity Force')!.lines.find((l) => /cooldown/.test((l.notes ?? []).join(' ')))!;
    const sb = /\(([\d.]+) s cooldown\)/.exec((tfProc.notes ?? []).join(' '))!;
    expect(r.combo.steps[4].time! - r.combo.steps[2].time!).toBeGreaterThanOrEqual(Number(sb[1]) - 1e-9);
    // without an ability in between there is no second proc
    const r2 = engine.damageCalc({ championId: 'Garen', level: 11, itemIds: [tf], target: { maxHealth: 5000, armor: 0, magicResist: 0 }, combo: ['Q', 'A', 'A', 'A'] });
    expect(r2.combo.steps.map((s) => /Trinity Force/.test(s.what))).toEqual([false, true, false, false]);
  });
  it('ranks: the engine\'s skill order by default, clamped and flagged when asked for the impossible', () => {
    const r = engine.damageCalc({ championId: 'Jinx', level: 3, target: { maxHealth: 1000, armor: 0, magicResist: 0 } });
    expect(r.ranks.Q + r.ranks.W + r.ranks.E + r.ranks.R).toBe(3);
    expect(r.ranks.R).toBe(0);
    expect(ability(r, 'R').notes).toContain('not learned at this level');
    const odd = engine.damageCalc({ championId: 'Jinx', level: 3, ranks: { R: 7, Q: 5 }, target: { maxHealth: 1000, armor: 0, magicResist: 0 } });
    expect(odd.ranks.R).toBe(3);
    expect(odd.warnings.length).toBeGreaterThanOrEqual(2);
  });
  it('cooldowns and costs after haste', () => {
    // Malignance: 15 ability haste, 20 ultimate haste. Karthus R rank 2: base cooldown × 100 / (100 + 35)
    const r = engine.damageCalc({ championId: 'Karthus', level: 11, itemIds: [item('Malignance')], target: { maxHealth: 1000, armor: 0, magicResist: 0 } });
    const base = kitOf('Karthus').abilities.R.cooldown[1];
    expect(ability(r, 'R').cooldown).toBeCloseTo(base * 100 / 135, 9);
    expect(ability(r, 'R').cost).toMatchObject({ resource: 'Mana' });
    // Soraka's Astral Infusion: mana plus a health cost
    const s = engine.damageCalc({ championId: 'Soraka', level: 9, ranks: { W: 5 }, target: { maxHealth: 1000, armor: 0, magicResist: 0 } });
    expect(ability(s, 'W').cost!.healthCost).toBeGreaterThan(0);
  });

  it('every damaging part of every champion, at level 1 and rank 1 with no items against a 0 / 0 dummy, is its base', () => {
    const problems: string[] = [];
    let checked = 0;
    for (const k of data.kits as ChampionKit[]) {
      const r = engine.damageCalc({ championId: k.id, level: 1, ranks: { Q: 1, W: 1, E: 1, R: 1 }, crit: 'none', target: { maxHealth: 1000, armor: 0, magicResist: 0 } });
      // the level-1 sheet, worked out from the kit's base stats alone (no growth at level 1, no bonus stats)
      const b = k.base;
      const stat: Record<string, number> = {
        ap: 0, ad: b.attackDamage[0], bonusAd: 0, baseAd: b.attackDamage[0], maxHealth: b.health[0], bonusHealth: 0, armor: b.armor[0], bonusArmor: 0,
        mr: b.magicResist[0], bonusMr: 0, maxMana: k.usesMana ? b.mana[0] : 0, bonusMana: 0, lethality: 0, critChance: 0, attackSpeed: b.attackSpeed,
        moveSpeed: b.moveSpeed, targetMaxHealth: 1000, targetCurrentHealth: 1000, targetMissingHealth: 0,
      };
      const c0 = (c: number | number[]) => (typeof c === 'number' ? c : c[0]);
      const expectLine = (p: EffectPart, line: DamageReport['abilities'][number]['lines'][number] | undefined, where: string) => {
        if (!line) { problems.push(`${where}: no line`); return; }
        let v = p.base[0];
        for (const x of p.ratios) {
          let c = c0(x.coeff);
          for (const cs of x.coeffScaling ?? []) c += c0(cs.coeff) * stat[cs.stat];
          v += c * stat[x.stat];
        }
        // a part the kit stores net of the basic attack it empowers gets the attack's 100% AD back (kit-driven, `blend`)
        if (/net of the basic attack it empowers/i.test((p as { blend?: string }).blend ?? '')) v += stat.ad;
        const hits = p.hits === undefined ? 1 : typeof p.hits === 'number' ? p.hits : p.hits[0];
        v *= hits;
        checked++;
        if (Math.abs(line.raw - v) > 1e-6 * Math.max(1, Math.abs(v))) problems.push(`${where}: raw ${line.raw} ≠ ${v}`);
        if (Math.abs(line.afterMitigation - line.raw) > 1e-6 * Math.max(1, Math.abs(v))) problems.push(`${where}: after mitigation ${line.afterMitigation} ≠ raw ${line.raw} against 0 / 0`);
      };
      for (const slot of ['Q', 'W', 'E', 'R'] as const) {
        const a = k.abilities[slot];
        const ab = r.abilities.find((x) => x.slot === slot)!;
        a.parts.forEach((p, i) => { if (p.kind === 'damage' && (p.recipient ?? 'enemy') === 'enemy') expectLine(p, ab.lines[i], `${k.id} ${slot}[${i}]`); });
      }
      const pa = r.abilities.find((x) => x.slot === 'P');
      (k.passive?.parts ?? []).forEach((p, i) => { if (p.kind === 'damage' && (p.recipient ?? 'enemy') === 'enemy') expectLine(p, pa?.lines[i], `${k.id} passive[${i}]`); });
    }
    expect(problems).toEqual([]);
    expect(checked).toBeGreaterThan(500);
  });

  it('is fast enough to recompute on every input change', () => {
    const req = { championId: 'Jinx', level: 16, itemIds: ['Infinity Edge', 'Kraken Slayer', 'Phantom Dancer', "Lord Dominik's Regards", 'Bloodthirster', "Berserker's Greaves"].map(item), target: { maxHealth: 3000, armor: 120, magicResist: 80, currentHealthPercent: 70 } };
    engine.damageCalc(req);
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) engine.damageCalc({ ...req, target: { ...req.target, armor: 100 + i } });
    expect((performance.now() - t0) / 20).toBeLessThan(10);
  });
  it('does not touch the valuation: the same item valued before and after a damage report', () => {
    const scenario = data.scenarios[0];
    const before = engine.valueItem(item('Kraken Slayer'), { scenario, championId: 'Jinx' });
    engine.damageCalc({ championId: 'Jinx', level: 11, itemIds: [item('Kraken Slayer')], target: { maxHealth: 1000, armor: 0, magicResist: 0 } });
    expect(engine.valueItem(item('Kraken Slayer'), { scenario, championId: 'Jinx' })).toEqual(before);
  });
});
