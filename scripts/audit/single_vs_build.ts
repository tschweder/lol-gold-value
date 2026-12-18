import { data, engine, sc, item } from './h.ts';
const S = sc('mid-bruiser');
const pairs: [string, string][] = [["Kraken Slayer", 'Jinx'], ["Rabadon's Deathcap", 'Karthus'], ["Blade of The Ruined King", 'Vayne'], ["Terminus", 'Vayne'], ["Nashor's Tooth", 'Teemo'], ["Liandry's Torment", 'Brand'], ["Trinity Force", 'Camille'], ["Black Cleaver", 'Darius'], ["Sunfire Aegis", 'Ornn'], ["Muramana", 'Ezreal'], ["Lich Bane", 'Ahri'], ["Infinity Edge", 'Jinx'], ["Guinsoo's Rageblade", 'Kaisa'], ["Heartsteel", 'Sion']];
console.log('item | champ | valueItem total (stat+passive) | valueBuild([item]) total (stat+passive) | ratio passive');
for (const [i, c] of pairs) {
  const it: any = item(i);
  const a = engine.valueItem(it.id, { scenario: S, championId: c });
  const b = engine.valueBuild([it.id], { scenario: S, championId: c }).items[0];
  console.log(`${i.padEnd(26)} ${c.padEnd(8)} item: ${Math.round(a.totals.totalGold)} (${Math.round(a.totals.statGold)}+${Math.round(a.totals.passiveGold)}) ${(a.totals.efficiency * 100).toFixed(0)}%   build: ${Math.round(b.totals.totalGold)} (${Math.round(b.totals.statGold)}+${Math.round(b.totals.passiveGold)}) ${(b.totals.efficiency * 100).toFixed(0)}%   passive ratio ${(a.totals.passiveGold / b.totals.passiveGold).toFixed(2)} stat ratio ${(a.totals.statGold / b.totals.statGold).toFixed(2)}`);
}
