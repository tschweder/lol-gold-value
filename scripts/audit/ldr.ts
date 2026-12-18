import { data, engine, sc, item } from './h.ts';
for (const [p, lv] of [['early-squishy', 6], ['early-squishy', 9], ['early-squishy', 11], ['early-bruiser', 11], ['mid-squishy', 14], ['mid-bruiser', 18]] as const) {
  const S = { ...sc(p), level: lv };
  for (const c of [undefined, 'Jinx']) { const v = engine.valueItem(item("Lord Dominik's Regards").id, { scenario: S, championId: c }); const e = v.effects[0]; console.log(`${p} @ level ${lv} ${c ?? 'generic'}: giant-slayer ${e.gold.toFixed(0)} g (isCost ${!!e.isCost}), item total ${Math.round(v.totals.totalGold)} eff ${(v.totals.efficiency * 100).toFixed(1)}%`); }
}
