// Regression tests for the calibration pass (docs/wave3-backlog.md): one block per engine bug that was fixed, on the
// generated kits where the bug was reported on real champions. Skipped when data/generated/champion-kits.json is absent.

import { describe, expect, it } from 'vitest';
import { engineFor, findScenario, hasRealKits } from './helpers.ts';
import { rotate, kitHasAllyHealOrShield } from '../src/index.ts';
import type { ItemValuation } from '../src/index.ts';

const real = hasRealKits();

describe.runIf(real)('calibration regressions on the real kits', async () => {
  const { data, engine } = await engineFor('real');
  const mid = findScenario(data.scenarios);
  const kit = (id: string) => data.kits.find((k) => k.id === id)!;
  const item = (name: string) => data.items.find((i) => i.name === name)!;
  const effect = (v: ItemValuation, id: string) => v.effects.find((e) => e.effectId === id)!;

  describe('A1. a cooldown refund never has a negative value', () => {
    it('Navori Flickerblade, Axiom Arc, Spear of Shojin and Actualizer on every champion in every preset', () => {
      const offenders: string[] = [];
      for (const scenario of data.scenarios) for (const k of data.kits) {
        for (const [name, id] of [['Navori Flickerblade', 'refund'], ['Axiom Arc', 'refund'], ['Spear of Shojin', 'basic-haste'], ['Actualizer', 'cooldown-tick']] as const) {
          const e = effect(engine.valueItem(item(name).id, { scenario, championId: k.id }), id);
          if (e.gold < -1e-6) offenders.push(`${name} on ${k.id} (${scenario.id}): ${e.gold.toFixed(2)} g`);
        }
      }
      expect(offenders).toEqual([]);
    });
    it('the two champions from the bug report: Karthus and Gwen', () => {
      for (const id of ['Karthus', 'Gwen']) expect(engine.valueItem(6675, { scenario: mid, championId: id }).totals.passiveGold, id).toBeGreaterThanOrEqual(0);
      // Karthus no longer casts more of his Wall when cooldowns get shorter: basic ability haste cannot hurt him
      expect(engine.championProfile('Karthus', mid).statFit.basicAbilityHaste!.unclamped).toBeGreaterThanOrEqual(0);
    });
    it('basic ability haste and ability haste never lower any champion\'s output-plus-own-healing', () => {
      for (const scenario of [mid, findScenario(data.scenarios, 'early-squishy'), findScenario(data.scenarios, 'late-tank')]) for (const k of data.kits) {
        const lo = engine.debug.loadout(k.id, scenario);
        const w = 0.4;                                                    // CONSTANTS.SELF_HEAL_CAST_WEIGHT
        const score = (bag: typeof lo.bag) => { const r = rotate(k, scenario.level, bag, scenario, { utilityRef: 0 }); return r.O + w * r.E; };
        const s0 = score(lo.bag);
        for (const stat of ['basicAbilityHaste', 'abilityHaste'] as const) for (const add of [10, 40]) {
          expect(score({ ...lo.bag, [stat]: (lo.bag[stat] ?? 0) + add }), `${k.id} ${scenario.id} +${add} ${stat}`).toBeGreaterThanOrEqual(s0 - 1e-6);
        }
      }
    });
  });

  describe('A2. onUltimate triggers for ultimates without damage parts', () => {
    it("Zeke's Convergence storm on Alistar, Taric, Soraka, Shen, Janna and Lulu", () => {
      for (const id of ['Alistar', 'Taric', 'Soraka', 'Shen', 'Janna', 'Lulu']) {
        expect(effect(engine.valueItem(3050, { scenario: mid, championId: id }), 'storm-damage').gold, id).toBeGreaterThan(50);
      }
    });
    it("Malignance's burn still needs a damaging ultimate", () => {
      expect(effect(engine.valueItem(3118, { scenario: mid, championId: 'Taric' }), 'burn').gold).toBe(0);
      expect(effect(engine.valueItem(3118, { scenario: mid, championId: 'Karthus' }), 'burn').gold).toBeGreaterThan(100);
    });
  });

  describe('A3. an amplifier for allies only applies to the matching share of their damage', () => {
    it('Abyssal Mask: "12% more magic damage" for allies is far below 12% of everything', () => {
      const v = engine.valueItem(8020, { scenario: mid, tunables: { 8020: { allyCurseUptime: 1 } } });
      const x = engine.debug.exchangeRates(mid);
      const all = 12 * x.GPO * mid.alliesAffected;                        // what the bug paid: 12% of all allied damage
      expect(effect(v, 'curse-allies').gold).toBeLessThan(0.75 * all);
      expect(effect(v, 'curse-allies').gold).toBeGreaterThan(0.25 * all);
    });
  });

  describe('A5. reference users', () => {
    const users = (name: string) => engine.debug.referenceUsers(item(name).id, mid);
    it('no alphabetical tie-break: Swiftmarch is not valued on Aatrox, Ahri, Akali, Akshan, Alistar', () => {
      const u = users('Swiftmarch');
      expect(u.slice(0, 5)).not.toEqual(['Aatrox', 'Ahri', 'Akali', 'Akshan', 'Alistar']);
      expect([...u].sort().join()).not.toBe(u.join());
      expect(u.length).toBeLessThan(data.kits.length / 2);
    });
    it('support items are valued on supports', () => {
      for (const name of ['Bloodsong', 'Solstice Sleigh', "Shurelya's Battlesong", 'Locket of the Iron Solari', "Knight's Vow"]) {
        for (const id of users(name)) expect(kit(id).tags, `${name}: ${id}`).toContain('Support');
      }
      for (const name of ['Ardent Censer', 'Staff of Flowing Water', 'Moonstone Renewer', 'Redemption']) {
        for (const id of users(name)) { expect(kit(id).archetype, `${name}: ${id}`).toBe('enchanter'); expect(kitHasAllyHealOrShield(kit(id)), id).toBe(true); }
      }
    });
    it('stat-less items are not averaged over all champions', () => {
      for (const name of ['Elixir of Sorcery', 'Elixir of Wrath', 'Scorchclaw Pup']) expect(users(name).length, name).toBeLessThan(data.kits.length / 2);
      // Elixir of Sorcery's ability power is valued on champions who use ability power
      const ap = effect(engine.valueItem(item('Elixir of Sorcery').id, { scenario: mid }), 'ap').gold;
      const lux = effect(engine.valueItem(item('Elixir of Sorcery').id, { scenario: mid, championId: 'Lux' }), 'ap').gold;
      expect(ap).toBeGreaterThan(0.7 * lux);
    });
    it('melee passives are valued on melee champions, ranged-only items on ranged ones', () => {
      for (const name of ['Ravenous Hydra', 'Sundered Sky', 'Titanic Hydra', 'Stridebreaker', 'Tiamat', "Sterak's Gage"]) for (const id of users(name)) expect(kit(id).attackType, `${name}: ${id}`).toBe('melee');
      for (const id of users("Runaan's Hurricane")) expect(kit(id).attackType, id).toBe('ranged');
    });
    it('mana items are valued on mana users of the right kind', () => {
      for (const name of ['Muramana', 'Manamune', 'Essence Reaver']) for (const id of users(name)) { expect(kit(id).usesMana, `${name}: ${id}`).toBe(true); expect(kit(id).adaptive, `${name}: ${id}`).toBe('physical'); }
      for (const name of ["Luden's Echo", 'Blackfire Torch', "Archangel's Staff", 'Actualizer', 'Frozen Heart', 'Tear of the Goddess']) for (const id of users(name)) expect(kit(id).usesMana, `${name}: ${id}`).toBe(true);
      for (const no of ['Zyra', 'Sion', 'Ekko']) expect(users('Muramana')).not.toContain(no);
    });
    it('fighter and lethality items are not valued on crit marksmen', () => {
      for (const name of ['Black Cleaver', 'Eclipse', "Death's Dance", "Youmuu's Ghostblade", 'Serylda\'s Grudge']) for (const id of users(name)) expect(kit(id).archetype, `${name}: ${id}`).not.toBe('marksman');
    });
  });

  describe('A6. utilityShare gives utility ultimates ultimate-haste value', () => {
    it('Twisted Fate, Taric, Tryndamere, Bard and Mordekaiser at level 6 (long cooldowns)', () => {
      const early = findScenario(data.scenarios, 'early-bruiser');
      for (const id of ['TwistedFate', 'Taric', 'Bard', 'Mordekaiser']) {
        expect(kit(id).abilities.R.utilityShare, id).toBeGreaterThan(0);
        const p = engine.championProfile(id, early);
        expect(p.statFit.ultimateHaste!.fit, id).toBeGreaterThan(0.15);       // before: exactly 0
        expect(p.ultimate.shareOfOffense, id).toBeGreaterThan(0.05);
      }
      expect(engine.championProfile('TwistedFate', mid).statFit.ultimateHaste!.fit).toBeGreaterThan(0.3);
    });
    it('the utility is availability × utilityShare ÷ (1 − utilityShare) × the output without it', () => {
      for (const id of ['Tryndamere', 'Sivir', 'Leona', 'TwistedFate']) {
        const lo = engine.debug.loadout(id, mid);
        const u = kit(id).abilities.R.utilityShare!;
        const a = lo.rotation.abilities.R.availability;
        const rest = lo.rotation.O - lo.rotation.utility;
        expect(a, id).toBeGreaterThan(0.3);
        expect(a, id).toBeLessThan(1);
        expect(lo.rotation.utility, id).toBeCloseTo(a * u / (1 - u) * rest, 6);
      }
    });
    it('ultimate haste and ultimate refunds are worth something below a 90 s cooldown too (regression: the availability edge)', () => {
      // Darius and Zed at level 11: ultimates of about 90 to 100 s
      for (const id of ['Darius', 'Zed', 'Aatrox', 'Jinx']) expect(engine.championProfile(id, mid).statFit.ultimateHaste!.fit, id).toBeGreaterThan(0.1);
      expect(effect(engine.valueItem(item('Axiom Arc').id, { scenario: mid }), 'refund').gold).toBeGreaterThan(40);          // was 2 g
      expect(effect(engine.valueItem(item('Experimental Hexplate').id, { scenario: mid }), 'ult-haste').gold).toBeGreaterThan(100);
      // a toggle still gains nothing
      expect(engine.championProfile('Anivia', mid).statFit.ultimateHaste!.fit).toBeLessThan(0.05);
    });
    it('the utility does not scale with unrelated stats: Malphite gains the same damage from AP with or without it', () => {
      const lo = engine.debug.loadout('Malphite', mid);
      const base = rotate(kit('Malphite'), mid.level, lo.bag, mid, { utilityRef: 1000 });
      const more = rotate(kit('Malphite'), mid.level, { ...lo.bag, abilityPower: (lo.bag.abilityPower ?? 0) + 100 }, mid, { utilityRef: 1000 });
      expect(more.utility).toBeCloseTo(base.utility, 6);
    });
  });

  describe('A8. cast budget and mana', () => {
    it('Corki, Teemo and Kog\'Maw use their basic abilities', () => {
      const casts = (id: string) => engine.debug.loadout(id, mid).rotation.abilities;
      expect(casts('Corki').Q.casts).toBeGreaterThan(1);
      expect(casts('Corki').W.casts).toBeGreaterThan(0.5);
      expect(casts('Corki').R.casts).toBeGreaterThan(2);
      expect(casts('KogMaw').Q.casts).toBeGreaterThan(1);
      expect(casts('KogMaw').E.casts).toBeGreaterThan(0.5);
      expect(casts('Teemo').Q.casts).toBeGreaterThan(1);
      for (const id of ['Corki', 'KogMaw', 'Teemo']) {
        const by = engine.championProfile(id, mid).offense.bySource;
        expect(by.Q + by.W + by.E, id).toBeGreaterThan(0);
      }
    });
    it('Karthus: mana is not worth far more than ability power, alone or inside a build', () => {
      const p = engine.championProfile('Karthus', mid);
      expect(p.statFit.mana!.fit).toBeLessThan(1.5 * p.statFit.abilityPower!.fit);
      const b = engine.valueBuild([item("Luden's Echo").id, item("Sorcerer's Shoes").id, item("Rabadon's Deathcap").id], { scenario: mid, championId: 'Karthus' });
      const mana = b.statBreakdown.find((l) => l.stat === 'mana')!;
      // a mana user's single mana item is not a clamp artefact: the fit, and the fight model's own answer before any
      // clamp, stay below the 2.5 cap (mana is priced through what it adds: the casts it pays for, in gold ÷ wiki price)
      expect(mana.fit).toBeLessThan(2.5);
      expect(mana.fit).toBeGreaterThanOrEqual(0.5);
      expect(p.statFit.mana!.unclamped).toBeLessThan(2.5);
      // he is short of mana in the standard loadout and still keeps casting Lay Waste
      const r = engine.debug.loadout('Karthus', mid).rotation;
      expect(r.manaSpent).toBeLessThan(r.manaNeed);
      expect(r.abilities.Q.casts).toBeGreaterThan(8);
    });
    it('mana outside the fight: every mana user is at the floor or above it; mana granted by a passive is priced the same way', () => {
      const floor = 0.5;                                                  // CONSTANTS.MANA_OUT_OF_FIGHT_FLOOR
      const tf = engine.championProfile('TwistedFate', mid).statFit;
      expect(tf.mana!.fit).toBe(floor);
      expect(tf.mana!.unclamped).toBeLessThan(floor);                     // the fight model's own answer stays visible
      expect(tf.baseManaRegenPercent!.fit).toBe(floor);
      expect(engine.championProfile('Karthus', mid).statFit.mana!.fit).toBeGreaterThan(floor);
      expect(engine.championProfile('Riven', mid).statFit.mana!.fit).toBe(0);
      // stat line: 300 mana on Twisted Fate = 150 g, with the assumption named in the note
      const line = engine.valueItem(item('Sapphire Crystal').id, { scenario: mid, championId: 'TwistedFate' }).stats[0];
      expect(line.gold).toBeCloseTo(150, 6);
      expect(line.note).toMatch(/out-of-fight floor/);
      // Tear's Manaflow stacks (180 mana by default) on the same champion: 90 g, and the step says why
      const stacks = effect(engine.valueItem(item('Tear of the Goddess').id, { scenario: mid, championId: 'TwistedFate' }), 'mana-stacks');
      expect(stacks.gold).toBeCloseTo(90, 6);
      expect(stacks.steps.map((x) => x.formula ?? '').join(' ')).toMatch(/out-of-fight floor/);
      // and inside a build
      // (the floor is the stat fit; an item's playstyle weight comes on top of it, so compare without that weight)
      const b = engine.valueBuild([item("Luden's Echo").id], { scenario: mid, championId: 'TwistedFate', offenseShare: 'neutral' });
      expect(b.statBreakdown.find((l) => l.stat === 'mana')!.fit).toBeGreaterThanOrEqual(floor);
      const weighted = engine.valueBuild([item("Luden's Echo").id], { scenario: mid, championId: 'TwistedFate' });
      expect(weighted.statBreakdown.find((l) => l.stat === 'mana')!.fit).toBeGreaterThanOrEqual(floor * weighted.items[0].role!.offenseWeight - 1e-9);
    });
    it('no champion reaches the mana fit clamp', () => {
      for (const k of data.kits) expect(engine.championProfile(k.id, mid).statFit.mana!.unclamped, k.id).toBeLessThan(2.5);
    });
  });

  describe('schema additions on real items', () => {
    it('heal and shield power is priced sanely: Moonstone on Soraka', () => {
      const v = engine.valueItem(item('Moonstone Renewer').id, { scenario: mid, championId: 'Soraka' });
      expect(v.totals.efficiency!).toBeLessThan(2.2);                     // was 286%
      expect(engine.championProfile('Soraka', mid).statFit.healShieldPowerPercent!.unclamped).toBeLessThan(2);
      // and Spirit Visage is not heal and shield power: nothing for the heals she gives to allies
      const visage = effect(engine.valueItem(item('Spirit Visage').id, { scenario: mid, championId: 'Soraka' }), 'heal-amp');
      expect(visage.type).toBe('healingReceived');
      expect(visage.gold).toBeLessThan(1000);                             // was 3435 g; she does heal herself with Starcall
    });
    it('champion conditions: the wrong users get nothing', () => {
      expect(engine.valueItem(item('Actualizer').id, { scenario: mid, championId: 'Katarina' }).totals.passiveGold).toBe(0);
      expect(effect(engine.valueItem(item('Echoes of Helia').id, { scenario: mid, championId: 'Zed' }), 'soul-heal').gold).toBe(0);
      expect(effect(engine.valueItem(item('Horizon Focus').id, { scenario: mid, championId: 'Darius' }), 'amp').gold).toBe(0);
      expect(effect(engine.valueItem(item('Ardent Censer').id, { scenario: mid, championId: 'Jinx' }), 'buff').gold).toBe(0);
      expect(effect(engine.valueItem(item('Manamune').id, { scenario: mid, championId: 'Riven' }), 'ad-from-mana').gold).toBe(0);
    });
    it("Actualizer's doubled mana cost is a negative line; everything else stays non-negative", () => {
      const v = engine.valueItem(item('Actualizer').id, { scenario: mid, championId: 'Cassiopeia' });
      expect(effect(v, 'mana-cost').gold).toBeLessThan(0);
      expect(effect(v, 'mana-cost').isCost).toBe(true);
      expect(effect(v, 'ability-amp').gold).toBeGreaterThan(0);
    });
    it('an optional active is never worth less than nothing: its cost is capped at its benefits', () => {
      for (const scenario of data.scenarios) for (const k of data.kits) {
        const v = engine.valueItem(item('Actualizer').id, { scenario, championId: k.id });
        expect(v.totals.passiveGold, `${k.id} ${scenario.id}`).toBeGreaterThanOrEqual(-1e-6);
      }
      expect(engine.valueItem(item('Actualizer').id, { scenario: mid }).totals.passiveGold).toBeGreaterThan(0);
    });
    it('Cleave follows scenario.targetsHit', () => {
      const id = item('Ravenous Hydra').id;
      const duel = effect(engine.valueItem(id, { scenario: { ...mid, id: 'duel', targetsHit: 1 }, championId: 'Riven' }), 'cleave').gold;
      const pair = effect(engine.valueItem(id, { scenario: { ...mid, id: 'pair', targetsHit: 2 }, championId: 'Riven' }), 'cleave').gold;
      const base = effect(engine.valueItem(id, { scenario: mid, championId: 'Riven' }), 'cleave').gold;
      expect(duel).toBe(0);
      expect(pair).toBeGreaterThan(1.5 * base);                           // 1 other enemy instead of 0.5
    });
    it('Swiftmarch: adaptive force is one line, attack damage or ability power', () => {
      const ids = (c: string) => engine.valueItem(item('Swiftmarch').id, { scenario: mid, championId: c }).effects.filter((e) => e.gold > 0 && e.passiveName !== 'Stat block').map((e) => e.effectId);
      expect(ids('Jinx')).toEqual(['adaptive']);
      expect(ids('Lux')).toEqual(['adaptive']);
    });
    it('same-item stat grants feed each other: Awe reads the Manaflow mana', () => {
      const id = item('Manamune').id;
      const none = effect(engine.valueItem(id, { scenario: mid, championId: 'Ezreal', tunables: { [id]: { manaflowMana: 0 } } }), 'ad-from-mana').gold;
      const full = effect(engine.valueItem(id, { scenario: mid, championId: 'Ezreal', tunables: { [id]: { manaflowMana: 360 } } }), 'ad-from-mana').gold;
      expect(full).toBeGreaterThan(none * 1.1);
    });
  });

  describe('conventions in builds', () => {
    it('a build does not leak its suppression into the generic row of an item (regression)', () => {
      const morello = item('Morellonomicon').id;
      engine.valueBuild([item('Thornmail').id, morello], { scenario: findScenario(data.scenarios, 'late-bruiser') });
      expect(effect(engine.valueItem(morello, { scenario: findScenario(data.scenarios, 'late-bruiser') }), 'wounds').gold).toBe(275);
    });
    it('Grievous Wounds counts once: Thornmail + Morellonomicon', () => {
      const b = engine.valueBuild([item('Thornmail').id, item('Morellonomicon').id], { scenario: mid, championId: 'Malphite' });
      const wounds = b.items.flatMap((v) => v.effects.filter((e) => e.effectId === 'wounds'));
      expect(wounds.map((e) => e.gold).sort((a, z) => a - z)).toEqual([0, 275]);
      expect(b.suppressed).toHaveLength(1);
      expect(b.suppressed[0]).toMatchObject({ itemId: item('Morellonomicon').id, effectId: 'wounds' });
      // Thornmail's reflect, in the same passive as its wounds, is still counted
      expect(effect(b.items[0], 'reflect').gold).toBeGreaterThan(0);
      // every Grievous Wounds item carries the same value
      for (const name of ['Thornmail', 'Bramble Vest', 'Morellonomicon', 'Oblivion Orb', 'Mortal Reminder', "Executioner's Calling", 'Chempunk Chainsword']) {
        expect(effect(engine.valueItem(item(name).id, { scenario: mid }), 'wounds').gold, name).toBe(275);
      }
    });
    it('Muramana and Seraph\'s Embrace can be owned together and both Awe passives count; two Tear items cannot', () => {
      const both = engine.valueBuild([item('Muramana').id, item("Seraph's Embrace").id], { scenario: mid, championId: 'Ezreal' });
      expect(both.suppressed).toEqual([]);
      const tears = engine.valueBuild([item('Manamune').id, item("Archangel's Staff").id], { scenario: mid, championId: 'Ezreal' });
      expect(tears.suppressed.length).toBeGreaterThan(0);
      // the reason names the limit in player language, not the game's group id
      expect(tears.warnings.join(' ')).toMatch(/only one Tear of the Goddess item/);
      expect(tears.warnings.join(' ')).not.toMatch(/TearItems/);
      expect(tears.items[1].notOwnable).toBeDefined();
      expect(tears.items[1].totals.totalGold).toBe(0);
    });
    it('free upgrades, transforms and free items are flagged for the UI', () => {
      const flagged = data.items.filter((i) => !i.rankable);
      expect(flagged.filter((i) => i.class === 'boots' && i.bootsTier === 3)).toHaveLength(7);
      expect(flagged.filter((i) => i.class === 'support-quest')).toHaveLength(7);           // everything but World Atlas
      expect(data.items.filter((i) => i.transformOf !== undefined)).toHaveLength(7);
      for (const i of flagged) expect(i.costNote, i.name).toBeTruthy();
      expect(item('World Atlas').rankable).toBe(true);
      expect(item('Crimson Lucidity').freeUpgradeOf).toBe(item('Ionian Boots of Lucidity').id);
      expect(item('Bloodsong').freeUpgradeOf).toBe(item('Bounty of Worlds').id);
      for (const i of data.items.filter((x) => x.rankable)) { expect(i.cost.total, i.name).toBeGreaterThan(0); expect(i.costNote, i.name).toBeUndefined(); }
    });
  });
});
