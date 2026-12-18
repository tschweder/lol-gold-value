import { data, engine, sc } from './h.ts';
const S = sc(process.argv[2] ?? 'mid-bruiser');
const rows = engine.tableRows({ scenario: S });
const byClass: Record<string, any[]> = {};
for (const v of rows) { const it: any = data.items.find((i: any) => i.id === v.itemId); (byClass[it.class] ??= []).push([v.name, v.cost, v.totals.statEfficiency, v.totals.efficiency, it.rankable, v.totals.passiveGold, v.totals.passiveGoldByGrade.C]); }
for (const [c, list] of Object.entries(byClass)) {
  list.sort((a, b) => (b[3] ?? 0) - (a[3] ?? 0));
  console.log(`\n== ${c} (${list.length})`);
  for (const r of list) console.log(`${String(r[0]).padEnd(32)} ${String(r[1]).padStart(5)}  stats ${r[2] === null ? ' n/a' : (r[2] * 100).toFixed(0).padStart(4)}%  total ${r[3] === null ? ' n/a' : (r[3] * 100).toFixed(0).padStart(4)}%  passive ${Math.round(r[5]).toString().padStart(5)} (C ${Math.round(r[6])}) ${r[4] ? '' : ' [not rankable]'}`);
}
