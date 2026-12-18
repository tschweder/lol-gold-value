import { data, engine, sc, item } from './h.ts';
import fs from 'node:fs';
const out: any = {};
for (const S of data.scenarios) { const rows = engine.tableRows({ scenario: S }); for (const v of rows) out[`${S.id}|${v.name}|${v.itemId}`] = { total: v.totals.totalGold, eff: v.totals.efficiency, effects: Object.fromEntries(v.effects.map((e: any) => [e.passiveRef + '/' + e.effectId, e.gold])) }; }
fs.writeFileSync(process.argv[2], JSON.stringify(out));
const S = sc('mid-bruiser');
for (const n of ['Actualizer', 'Redemption', 'Malignance', 'Fiendhunter Bolts', "Scout's Slingshot"]) { const v = engine.valueItem(item(n).id, { scenario: S }); console.log(`${n}: passive ${Math.round(v.totals.passiveGold)} total ${Math.round(v.totals.totalGold)} eff ${(v.totals.efficiency * 100).toFixed(1)}% | ${v.effects.map((e: any) => `${e.effectId} ${Math.round(e.gold)}`).join(', ')}`); }
