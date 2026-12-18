// Acceptance tests 3, 4 and 5 (SPEC §9): champion fit. Runs on the fixture kits and, when it exists,
// on the generated kits file (data/generated/champion-kits.json).

import { describe, expect, it } from 'vitest';
import { CONSTANTS, createEngine, loadoutVariant } from '../src/index.ts';
import type { ChampionKit, StatKey } from '../src/index.ts';
import { KIT_SETS, appData, engineFor, findScenario } from './helpers.ts';

function ratioSum(kit: ChampionKit, stats: string[]): number {
  let sum = 0;
  const visit = (ratios: { stat: string; coeff: number | number[]; coeffScaling?: { stat: string; coeff: number | number[] }[] }[]) => {
    for (const r of ratios) {
      const c = Array.isArray(r.coeff) ? Math.max(...r.coeff.map(Math.abs)) : Math.abs(r.coeff);
      if (stats.includes(r.stat)) sum += c;
      for (const cs of r.coeffScaling ?? []) if (stats.includes(cs.stat)) sum += 1;
    }
  };
  for (const s of ['Q', 'W', 'E', 'R'] as const) for (const p of kit.abilities[s].parts) visit(p.ratios);
  for (const p of kit.passive?.parts ?? []) visit(p.ratios);
  return sum;
}

describe.each(KIT_SETS)('champion fit on %s kits', async (kits) => {
  const { data, engine } = await engineFor(kits);

  it('3. Karthus: ultimate haste fit ≥ 5 × Anivia\'s, and Anivia\'s ≤ 0.15, in every preset', () => {
    expect(data.scenarios).toHaveLength(12);
    for (const scenario of data.scenarios) {
      const karthus = engine.championProfile('Karthus', scenario);
      const anivia = engine.championProfile('Anivia', scenario);
      const k = karthus.statFit.ultimateHaste!.fit, a = anivia.statFit.ultimateHaste!.fit;
      expect(a, `${scenario.id} Anivia`).toBeLessThanOrEqual(0.15);
      expect(k, `${scenario.id} Karthus`).toBeGreaterThan(0.1);
      expect(k, `${scenario.id} Karthus vs Anivia`).toBeGreaterThanOrEqual(5 * a);
      expect(anivia.ultimate.isToggle).toBe(true);
      expect(anivia.ultimate.availability).toBe(1);
      expect(karthus.ultimate.availability).toBeLessThan(1);
    }
  });

  it('4. champions that do not use mana: mana and base mana regen fit = 0', () => {
    const manaless = data.kits.filter((k) => !k.usesMana);
    expect(manaless.length).toBeGreaterThan(0);
    for (const scenario of [findScenario(data.scenarios, 'early-squishy'), findScenario(data.scenarios, 'mid-bruiser'), findScenario(data.scenarios, 'late-tank')]) {
      for (const kit of manaless) {
        const p = engine.championProfile(kit.id, scenario);
        expect(p.statFit.mana!.fit, `${kit.id} mana ${scenario.id}`).toBe(0);
        expect(p.statFit.baseManaRegenPercent!.fit, `${kit.id} mana regen ${scenario.id}`).toBe(0);
      }
    }
    // every champion that does use mana is at or above the out-of-fight floor, for both stats
    for (const kit of data.kits.filter((k) => k.usesMana)) {
      const p = engine.championProfile(kit.id, findScenario(data.scenarios));
      expect(p.statFit.mana!.fit, kit.id).toBeGreaterThanOrEqual(CONSTANTS.MANA_OUT_OF_FIGHT_FLOOR);
      expect(p.statFit.baseManaRegenPercent!.fit, kit.id).toBeGreaterThanOrEqual(CONSTANTS.MANA_OUT_OF_FIGHT_FLOOR);
      if (p.statFit.mana!.fit === CONSTANTS.MANA_OUT_OF_FIGHT_FLOOR && p.statFit.mana!.unclamped < CONSTANTS.MANA_OUT_OF_FIGHT_FLOOR) expect(p.statFit.mana!.reason, kit.id).toMatch(/assumed floor/);
    }
    // ... and a mana item is worth less on them: Sapphire Crystal (300 mana, 300 g) → 0 g of stats
    const v = engine.valueItem(1027, { scenario: findScenario(data.scenarios), championId: manaless[0].id });
    expect(v.totals.statGold).toBe(0);
  });

  it('5a. champions with no AP ratios anywhere in the kit: ability power fit ≤ 0.1', () => {
    const noAp = data.kits.filter((k) => ratioSum(k, ['ap']) === 0);
    expect(noAp.length).toBeGreaterThan(0);
    for (const scenario of data.scenarios) {
      for (const kit of noAp) expect(engine.championProfile(kit.id, scenario).statFit.abilityPower!.fit, `${kit.id} ${scenario.id}`).toBeLessThanOrEqual(0.1);
    }
  });

  it('5b. no AD ratios and (almost) no basic attacks: attack damage fit ≤ 0.1', async () => {
    // "Negligible auto uptime" is read as attacking at most 10% of the fight. No kit ships with a value that low
    // (mages default to 25%), so the test adds such champions: every kit without AD ratios, re-run at 5% uptime.
    const base = await appData(kits);
    const noAd = base.kits.filter((k) => ratioSum(k, ['ad', 'bonusAd', 'baseAd']) === 0 && k.archetype !== 'marksman').slice(0, 12);
    expect(noAd.length).toBeGreaterThan(0);
    const clones = noAd.map((k) => ({ ...k, id: `${k.id}__noAutos`, name: `${k.name} (no autos)`, autoUptime: 0.05 }));
    const withClones = createEngine({ ...base, kits: [...base.kits, ...clones] });
    for (const scenario of [findScenario(base.scenarios, 'early-squishy'), findScenario(base.scenarios, 'mid-bruiser'), findScenario(base.scenarios, 'late-tank')]) {
      for (const c of clones) expect(withClones.championProfile(c.id, scenario).statFit.attackDamage!.fit, `${c.id} ${scenario.id}`).toBeLessThanOrEqual(0.1);
    }
    // As shipped (25% of the fight attacking), the same champions stay low but not negligible:
    const mid = findScenario(data.scenarios);
    for (const k of noAd.filter((x) => x.autoUptime <= 0.3)) expect(engine.championProfile(k.id, mid).statFit.attackDamage!.fit, k.id).toBeLessThanOrEqual(0.25);
  });

  it('fits are clamped to [0, 2.5] and the unclamped value is reported', () => {
    const scenario = findScenario(data.scenarios);
    for (const kit of data.kits) {
      const p = engine.championProfile(kit.id, scenario);
      for (const [stat, f] of Object.entries(p.statFit)) {
        expect(f!.fit, `${kit.id} ${stat}`).toBeGreaterThanOrEqual(0);
        expect(f!.fit, `${kit.id} ${stat}`).toBeLessThanOrEqual(2.5);
        expect(Number.isFinite(f!.unclamped), `${kit.id} ${stat}`).toBe(true);
        expect(f!.reason.length).toBeGreaterThan(5);
      }
    }
  });

  it('utility stats have fit 1', () => {
    const scenario = findScenario(data.scenarios);
    const p = engine.championProfile(data.kits[0].id, scenario);
    for (const s of ['moveSpeedFlat', 'moveSpeedPercent', 'tenacityPercent', 'slowResistPercent', 'goldPer10', 'baseHealthRegenPercent'] as StatKey[]) expect(p.statFit[s]!.fit).toBe(1);
  });

  it('exchange rates are positive and finite in every preset', () => {
    for (const scenario of data.scenarios) {
      const x = engine.debug.exchangeRates(scenario);
      expect(x.GPO, scenario.id).toBeGreaterThan(10);
      expect(x.GPO, scenario.id).toBeLessThan(500);
      expect(x.GPE, scenario.id).toBeGreaterThan(10);
      expect(x.GPE, scenario.id).toBeLessThan(500);
      expect(x.offense.length).toBeGreaterThanOrEqual(7);
      expect(x.defense.length).toBe(3);
    }
  });
});

describe('fixture champions play the way they obviously play (mid game vs bruiser)', async () => {
  const { data, engine } = await engineFor('fixture');
  const scenario = findScenario(data.scenarios);
  const fit = (id: string, s: StatKey) => engine.championProfile(id, scenario).statFit[s]!.fit;

  it('marksman: attack damage, attack speed and crit; not ability power or mana', () => {
    expect(fit('Jinx', 'attackDamage')).toBeGreaterThan(0.8);
    expect(fit('Jinx', 'attackSpeedPercent')).toBeGreaterThan(0.8);
    expect(fit('Jinx', 'critChancePercent')).toBeGreaterThan(0.8);
    expect(fit('Jinx', 'abilityPower')).toBeLessThan(0.2);
    // in the fight Jinx never runs out of mana; her mana fit is the out-of-fight floor (an assumption, said so in the reason)
    expect(fit('Jinx', 'mana')).toBe(CONSTANTS.MANA_OUT_OF_FIGHT_FLOOR);
    expect(engine.championProfile('Jinx', scenario).statFit.mana!.unclamped).toBeLessThan(0.2);
    expect(engine.championProfile('Jinx', scenario).statFit.mana!.reason).toMatch(/assumed floor/);
  });
  it('mages: ability power and magic penetration; not attack speed or crit', () => {
    for (const id of ['Karthus', 'Anivia']) {
      expect(fit(id, 'abilityPower'), id).toBeGreaterThan(0.5);
      expect(fit(id, 'magicPenFlat'), id).toBeGreaterThan(0.5);
      expect(fit(id, 'attackSpeedPercent'), id).toBeLessThan(0.25);
      expect(fit(id, 'critChancePercent'), id).toBeLessThan(0.25);
      expect(fit(id, 'lethality'), id).toBeLessThan(0.1);
    }
  });
  it('AD assassin: attack damage and lethality; no ability power, no mana', () => {
    expect(fit('Zed', 'attackDamage')).toBeGreaterThan(0.8);
    expect(fit('Zed', 'lethality')).toBeGreaterThan(0.8);
    expect(fit('Zed', 'abilityPower')).toBe(0);
    expect(fit('Zed', 'mana')).toBe(0);
  });
  it('tank: defensive stats fit best on the tank, damage stats do not', () => {
    for (const s of ['health', 'armor', 'magicResist'] as StatKey[]) {
      expect(fit('Malphite', s), s).toBeGreaterThan(fit('Jinx', s));
      expect(fit('Malphite', s), s).toBeGreaterThan(fit('Karthus', s));
    }
    // fit 1 is the typical buyer of the stat (the median over its users): a tank is well below it for damage stats
    expect(fit('Malphite', 'attackDamage')).toBeLessThan(0.75);
    expect(fit('Malphite', 'attackDamage')).toBeLessThan(fit('Riven', 'attackDamage'));
    expect(fit('Malphite', 'attackDamage')).toBeLessThan(fit('Malphite', 'armor'));
    expect(fit('Malphite', 'critChancePercent')).toBeLessThan(0.75);
    expect(fit('Malphite', 'critChancePercent')).toBeLessThan(0.6 * fit('Jinx', 'critChancePercent'));
  });
  it('manaless fighter: attack damage yes, mana and ability power no', () => {
    expect(fit('Riven', 'attackDamage')).toBeGreaterThan(0.8);
    expect(fit('Riven', 'mana')).toBe(0);
    expect(fit('Riven', 'abilityPower')).toBe(0);
  });
  it('enchanter: heal and shield power, haste and ability power', () => {
    // Heal and shield power is priced through what it adds (D5): the extra health for allies at the health price,
    // divided by the wiki price of the stat. For a champion whose kit is healing that is of the order of 1.
    expect(fit('Soraka', 'healShieldPowerPercent')).toBeGreaterThan(0.5);
    expect(fit('Soraka', 'healShieldPowerPercent')).toBeLessThan(2);
    for (const id of ['Jinx', 'Karthus', 'Zed']) expect(fit(id, 'healShieldPowerPercent'), id).toBe(0);
    // Riven's own shield grows with it a little: priced through what it adds, that is not nothing, and far from a healer
    expect(fit('Riven', 'healShieldPowerPercent')).toBeGreaterThan(0);
    expect(fit('Riven', 'healShieldPowerPercent')).toBeLessThan(0.25 * fit('Soraka', 'healShieldPowerPercent'));
    expect(fit('Soraka', 'abilityHaste')).toBeGreaterThan(0.8);
    expect(fit('Soraka', 'abilityPower')).toBeGreaterThan(0.8);
    expect(fit('Soraka', 'attackDamage')).toBeLessThan(0.25);
  });
  it('loadout variants', () => {
    const byId = new Map(data.kits.map((k) => [k.id, k]));
    for (const id of ['Karthus', 'Anivia', 'Soraka', 'Malphite']) expect(loadoutVariant(byId.get(id)!), id).toBe('AP');
    for (const id of ['Jinx', 'Zed', 'Riven']) expect(loadoutVariant(byId.get(id)!), id).toBe('AD');
  });
  it('the profile explains the ultimate', () => {
    const karthus = engine.championProfile('Karthus', scenario);
    expect(karthus.ultimate.cooldown).toBeGreaterThan(90);
    expect(karthus.ultimate.shareOfOffense).toBeGreaterThan(0.05);
    expect(karthus.statFit.ultimateHaste!.reason).toMatch(/ready in \d+% of fights/);
    expect(engine.championProfile('Anivia', scenario).statFit.ultimateHaste!.reason).toMatch(/toggle/);
    expect(engine.championProfile('Zed', scenario).statFit.mana!.reason).toMatch(/Energy/);
    const total = Object.values(karthus.offense.bySource).reduce((s, x) => s + x, 0);
    expect(total).toBeCloseTo(karthus.offense.total, 6);
  });
});
