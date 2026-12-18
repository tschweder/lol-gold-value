import { data, engine, sc } from './h.ts';
const S = sc('mid-bruiser'); const m = new Map<string, string[]>(); const big = new Map<string, any>();
for (const k of data.kits as any[]) for (const v of engine.tableRows({ scenario: S, championId: k.id })) for (const e of v.effects) {
  if (e.fit >= 99) (m.get(`${v.name}/${e.effectId}`) ?? m.set(`${v.name}/${e.effectId}`, []).get(`${v.name}/${e.effectId}`)!).push(k.id);
  else if (e.fit > 4 && e.gold > 300) { const key = `${v.name}/${e.effectId}`; const cur = big.get(key); if (!cur || e.fit > cur.fit) big.set(key, { fit: e.fit, c: k.id, gold: e.gold, g: e.genericGold }); }
}
for (const [k, l] of m) console.log(`fit 99: ${k}: ${l.length} champions (${l.slice(0, 6).join(', ')}…)`);
console.log([...big.entries()].sort((a, b) => b[1].fit - a[1].fit).slice(0, 25).map(([k, x]) => `${k}: ${x.c} fit ${x.fit.toFixed(1)} (${Math.round(x.gold)} g vs generic ${Math.round(x.g)})`).join('\n'));
// top champion-mode efficiencies of rankable legendaries (mid-bruiser)
const top: any[] = [];
for (const k of data.kits as any[]) for (const v of engine.tableRows({ scenario: S, championId: k.id })) { const it: any = data.items.find((i: any) => i.id === v.itemId); if (it.rankable && it.class === 'legendary' && v.totals.efficiency > 2.0) top.push([k.id, v.name, v.totals.efficiency]); }
top.sort((a, b) => b[2] - a[2]);
console.log('\nchampion × rankable legendary above 200%:', top.length); console.log(top.slice(0, 40).map((x) => `${x[0]} ${x[1]} ${(x[2] * 100).toFixed(0)}%`).join('; '));
