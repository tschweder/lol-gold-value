// Acceptance tests 1 and 2 (SPEC §9):
//   1. Stats-only efficiency matches data/reference/wiki-item-efficiency.json within 1 gold for every SR item,
//      except the documented exceptions in wiki-vs-recomputed.json.
//   2. With no champion, every wiki-priced stat is worth exactly its wiki price.

import { describe, expect, it } from 'vitest';
import { engineFor, findScenario, readJson } from './helpers.ts';
import type { StatKey } from '../src/index.ts';

interface WikiRow { name: string; wiki_item_id: number; cost: number; stat_gold_value: number; efficiency_pct: number; unrounded_stat_gold_value_from_module: number; availability: string[] }
interface Recomputed { name: string; status: string; reason_category?: string; likely_reason?: string }

const wiki = readJson<{ items: WikiRow[] }>('data/reference/wiki-item-efficiency.json').items;
const recomputed = readJson<{ _meta: { mismatch_names: string[] }; items: Recomputed[] }>('data/reference/wiki-vs-recomputed.json');
const wikiStats = readJson<{ stats: { key: string; gold_per_point: number }[] }>('data/reference/wiki-stat-gold-values.json').stats;

/**
 * The six rows the Data Dragon recomputation in wiki-vs-recomputed.json could not match, and what each means HERE.
 * `reason` must equal the reason_category recorded in that file (the test checks it).
 */
const DOCUMENTED: Record<string, { reason: string; handling: 'cost-exception' | 'must-match' | 'not-on-summoners-rift'; note: string }> = {
  'Redemption': {
    reason: 'wiki_cost_wrong', handling: 'cost-exception',
    note: 'The wiki lists buy = 2250; its own recipe (850 + 600 + 850) and the game data say 2300. Stat value agrees (2250 g); our efficiency uses 2300 (97.83% instead of the wiki\'s 100%).',
  },
  "Doran's Shield": {
    reason: 'stat_hidden_in_passive_text', handling: 'must-match',
    note: 'Data Dragon hides the 4 health per 5 s in the passive text. Our item data comes from the game bins, which carry it as a stat (0.8 per second), so we must match the wiki here.',
  },
  'World Atlas': {
    reason: 'ddragon_description_empty', handling: 'must-match',
    note: 'Data Dragon has an empty description for World Atlas. The bins have the stats, so we must match the wiki here.',
  },
  "Guardian's Horn": { reason: 'stat_hidden_in_passive_text', handling: 'not-on-summoners-rift', note: 'ARAM / Arena item; not in the Summoner\'s Rift item set.' },
  'Spectral Cutlass': { reason: 'id_maps_to_other_mode_variant', handling: 'not-on-summoners-rift', note: 'ARAM / Nexus Blitz item (wiki id points at the Arena variant); not in the Summoner\'s Rift item set.' },
  "Veigar's Talisman of Ascension": { reason: 'placeholder_wiki_id', handling: 'not-on-summoners-rift', note: 'Placeholder wiki id 999999; not in the Summoner\'s Rift item set.' },
};

/** SR items the wiki table has no row for, by the wiki's own inclusion rules. */
const NOT_IN_WIKI_TABLE: Record<number, string> = {
  3330: 'Scarecrow Effigy - trinket (the wiki table skips trinkets and items with buy = 0)',
  3340: 'Stealth Ward - trinket, cost 0',
  3363: 'Farsight Alteration - trinket, cost 0',
  3364: 'Oracle Lens - trinket, cost 0',
  3599: "Kalista's Black Spear - champion-specific item, cost 0",
  3600: "Kalista's Black Spear (Sylas copy) - champion-specific item, cost 0",
};

describe('wiki oracle: stats-only gold value (acceptance 1)', async () => {
  const { data, engine } = await engineFor('fixture');
  const scenario = findScenario(data.scenarios);
  const wikiById = new Map(wiki.map((w) => [w.wiki_item_id, w]));

  it('the documented exception list is exactly the mismatch list of wiki-vs-recomputed.json, with the same reasons', () => {
    expect(Object.keys(DOCUMENTED).sort()).toEqual([...recomputed._meta.mismatch_names].sort());
    for (const [name, doc] of Object.entries(DOCUMENTED)) {
      const row = recomputed.items.find((r) => r.name === name);
      expect(row?.status, name).toBe('mismatch');
      expect(row?.reason_category, name).toBe(doc.reason);
    }
  });

  it('items not on Summoner\'s Rift among the documented rows are indeed absent from items.json', () => {
    for (const [name, doc] of Object.entries(DOCUMENTED)) {
      if (doc.handling !== 'not-on-summoners-rift') continue;
      expect(data.items.some((i) => i.name === name), name).toBe(false);
    }
  });

  it('every SR item either has a wiki row or is listed in NOT_IN_WIKI_TABLE', () => {
    const missing = data.items.filter((i) => !wikiById.has(i.id)).map((i) => i.id).sort((a, b) => a - b);
    expect(missing).toEqual(Object.keys(NOT_IN_WIKI_TABLE).map(Number).sort((a, b) => a - b));
  });

  it('stat gold value matches the wiki within 1 gold for every SR item with a wiki row', () => {
    const failures: string[] = [];
    let compared = 0;
    for (const item of data.items) {
      const w = wikiById.get(item.id);
      if (!w) continue;
      compared++;
      const v = engine.valueItem(item.id, { scenario });
      const statGold = v.stats.reduce((s, l) => s + l.genericGold, 0);
      if (Math.abs(statGold - w.unrounded_stat_gold_value_from_module) > 1) failures.push(`${item.name}: ours ${statGold.toFixed(2)} vs wiki ${w.unrounded_stat_gold_value_from_module}`);
      // the totals expose the same number as statEfficiency × cost
      expect((v.totals.statEfficiency ?? 0) * v.cost).toBeCloseTo(statGold, 6);
    }
    expect(failures).toEqual([]);
    expect(compared).toBe(210);
  });

  it('efficiency matches the wiki percentage, except Redemption (cost 2300, not 2250)', () => {
    const failures: string[] = [];
    for (const item of data.items) {
      const w = wikiById.get(item.id);
      if (!w) continue;
      const v = engine.valueItem(item.id, { scenario });
      const ours = Math.floor((v.totals.statEfficiency ?? 0) * 100 * 100 + 0.5) / 100;     // the wiki's rounding rule
      const doc = DOCUMENTED[item.name];
      if (doc?.handling === 'cost-exception') {
        expect(item.cost.total).toBe(2300);
        expect(w.cost).toBe(2250);
        expect(ours).toBeCloseTo(97.83, 2);
        expect(w.efficiency_pct).toBe(100);
        continue;
      }
      if (item.cost.total !== w.cost) failures.push(`${item.name}: cost ${item.cost.total} vs wiki ${w.cost}`);
      else if (Math.abs(ours - w.efficiency_pct) > 0.011) failures.push(`${item.name}: ${ours}% vs wiki ${w.efficiency_pct}%`);
    }
    expect(failures).toEqual([]);
  });

  it('the "must match" rows really match (bin-derived stats close the Data Dragon gaps)', () => {
    for (const [name, doc] of Object.entries(DOCUMENTED)) {
      if (doc.handling !== 'must-match') continue;
      const item = data.items.find((i) => i.name === name)!;
      const w = wikiById.get(item.id)!;
      const v = engine.valueItem(item.id, { scenario });
      expect(v.stats.reduce((s, l) => s + l.genericGold, 0), name).toBeCloseTo(w.unrounded_stat_gold_value_from_module, 2);
    }
  });
});

describe('wiki stat prices (acceptance 2)', async () => {
  const { data, engine } = await engineFor('fixture');
  const scenario = findScenario(data.scenarios);
  const wikiPrice = new Map(wikiStats.map((s) => [s.key, s.gold_per_point]));
  const statValues = readJson<{ stats: Record<StatKey, { goldPerPoint: number; source: string; wikiKey?: string; rederived?: number; pricing?: string }> }>('data/model/stat-values.json').stats;

  it('every wiki-anchored price in stat-values.json equals the wiki constant', () => {
    let anchors = 0;
    for (const [key, sv] of Object.entries(statValues)) {
      if (sv.source !== 'wiki-anchor') continue;
      anchors++;
      const perPoint = key === 'healthRegenFlatPerSecond' ? wikiPrice.get('hp5flat')! * 5 : wikiPrice.get(sv.wikiKey!)!;
      expect(sv.goldPerPoint, key).toBe(perPoint);
      if (sv.rederived !== undefined) expect(Math.abs(sv.rederived - sv.goldPerPoint), `${key} re-derivation`).toBeLessThan(0.05);
    }
    expect(anchors).toBe(24);
  });

  it('with no champion, every stat line is amount × wiki price with fit 1', () => {
    let lines = 0;
    for (const item of data.items) {
      const v = engine.valueItem(item.id, { scenario });
      for (const l of v.stats) {
        lines++;
        const sv = statValues[l.stat];
        const price = sv.source === 'wiki-anchor' ? sv.goldPerPoint : 0;
        expect(l.goldPerPoint, `${item.name} ${l.stat}`).toBe(price);
        expect(l.gold, `${item.name} ${l.stat}`).toBeCloseTo(l.amount * price, 9);
        expect(l.genericGold).toBe(l.gold);
        expect(l.fit).toBe(1);
      }
      expect(v.totals.statGold).toBeCloseTo(v.stats.reduce((s, l) => s + l.amount * l.goldPerPoint, 0), 9);
    }
    expect(lines).toBeGreaterThan(500);
  });

  it('the scenario does not move the stats-only number', () => {
    const a = engine.valueItem(3071, { scenario: findScenario(data.scenarios, 'early-squishy') });
    const b = engine.valueItem(3071, { scenario: findScenario(data.scenarios, 'late-tank') });
    expect(a.totals.statGold).toBe(b.totals.statGold);
    expect(a.totals.statEfficiency).toBe(b.totals.statEfficiency);
  });
});
